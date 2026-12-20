-- 101_library_schema.sql · P05 · library tables (A9), hybrid retrieval (A8.3)
--
-- The shared Supabase project is live (D21). This file only creates objects it owns and is
-- safe to run again: tables and indexes use IF NOT EXISTS, the function uses OR REPLACE.
-- It never drops or truncates anything. Loaded by pipeline/load.py (PostgREST upserts).
--
-- Modes are stored as text: 'easy' (MCU), 'normal' (+ Fox films), 'hard' (+ comics).
-- A row is visible in its mode_min and every harder mode.
--
-- Access: RLS is on with no policies, so anon and authenticated see nothing. Only the
-- server (service role, which bypasses RLS) reads the library and calls match_chunks.

create extension if not exists vector with schema extensions;

-- One row per wiki page that chunks come from. id = first 15 hex digits of
-- sha1('<wiki>|<title>'), so it stays stable across re-chunks and top-ups (A8.7).
create table if not exists public.sources (
  id        bigint primary key,
  wiki      text not null check (wiki in ('mcu', 'marvel')),
  kind      text not null check (kind in ('film', 'episode', 'series', 'issue', 'page')),
  title     text not null,
  label     text not null,                       -- citation label built from DB metadata (A8.6)
  year      smallint,
  url       text not null,
  mode_min  text not null check (mode_min in ('easy', 'normal', 'hard')),
  unique (wiki, title)
);

-- library.db entities that are in scope (mode_min not null). ids come from library.db.
create table if not exists public.entities (
  id        integer primary key,
  name      text not null,
  kind      text not null check (kind in ('character', 'team', 'item', 'event')),
  universe  text not null check (universe in ('mcu', 'fox', 'comics')),
  mode_min  text not null check (mode_min in ('easy', 'normal', 'hard')),
  title     text not null                        -- wiki page title
);

create table if not exists public.entity_links (
  a         integer not null references public.entities (id) on delete cascade,
  b         integer not null references public.entities (id) on delete cascade,
  relation  text not null check (relation in ('same_as', 'variant_of')),
  primary key (a, b, relation)
);
create index if not exists entity_links_b on public.entity_links (b);

create table if not exists public.aliases (
  alias_norm  text not null,                     -- resolver.norm() form
  entity_id   integer not null references public.entities (id) on delete cascade,
  mode_min    text not null check (mode_min in ('easy', 'normal', 'hard')),
  weight      real not null,
  primary key (alias_norm, entity_id)
);
create index if not exists aliases_entity_id on public.aliases (entity_id);

-- Chunks from pipeline/chunk.py. key = sha1(source|page|section|ordinal), stable across runs.
create table if not exists public.chunks (
  key         text primary key,
  source_id   bigint not null references public.sources (id) on delete cascade,
  section     text not null,
  ordinal     integer not null,
  mode_min    text not null check (mode_min in ('easy', 'normal', 'hard')),
  kind        text not null,                     -- chunk.py kind: movie, episode, character, issue…
  entity_ids  integer[] not null default '{}',
  anchor      text,                              -- section anchor for the citation URL, if any
  text        text not null,
  embedding   extensions.halfvec(768) not null,  -- gemini-embedding-001, RETRIEVAL_DOCUMENT, L2-normalized
  tsv         tsvector generated always as (to_tsvector('english'::regconfig, text)) stored
);

create index if not exists chunks_embedding_hnsw
  on public.chunks using hnsw (embedding extensions.halfvec_cosine_ops);
create index if not exists chunks_tsv_gin on public.chunks using gin (tsv);
create index if not exists chunks_entity_ids_gin on public.chunks using gin (entity_ids);
create index if not exists chunks_source_id on public.chunks (source_id);

-- Hybrid search (A8.3):
--   1. filter by mode (and by entities when given),
--   2. take a candidate pool from the HNSW index and from full-text search,
--   3. rank by w_vec × cosine similarity + w_text × ts_rank (normalized to 0..1),
--   4. return the top k.
-- query_embedding must come from the same model with task type RETRIEVAL_QUERY (D7).
-- The query text's words are OR-ed, so a natural question still finds partial keyword hits.
create or replace function public.match_chunks(
  query_embedding  extensions.halfvec(768),
  query_text       text,
  mode             text,
  entity_ids       integer[] default null,
  k                integer default 8,
  w_vec            real default 0.7,
  w_text           real default 0.3
)
returns table (
  key         text,
  source_id   bigint,
  section     text,
  mode_min    text,
  kind              text,
  chunk_entity_ids  integer[],
  text              text,
  similarity        real,
  text_rank   real,
  score       real
)
language plpgsql
stable
set search_path = public, extensions, pg_temp
set hnsw.ef_search = 100
set hnsw.iterative_scan = relaxed_order
as $$
#variable_conflict use_column
declare
  allowed  text[];
  tq       tsquery;
  pool     integer;
  ids      integer[] := nullif(match_chunks.entity_ids, '{}');
begin
  allowed := case match_chunks.mode
    when 'easy'   then array['easy']
    when 'normal' then array['easy', 'normal']
    when 'hard'   then array['easy', 'normal', 'hard']
  end;
  if allowed is null then
    raise exception 'match_chunks: unknown mode %', match_chunks.mode;
  end if;
  if match_chunks.k is null or match_chunks.k < 1 or match_chunks.k > 50 then
    raise exception 'match_chunks: k must be 1..50';
  end if;
  pool := greatest(match_chunks.k * 8, 64);

  tq := nullif(replace(plainto_tsquery('english', coalesce(match_chunks.query_text, ''))::text,
                       ' & ', ' | '), '')::tsquery;

  return query
  with vec as (
    select c.key as ckey,
           (1 - (c.embedding <=> match_chunks.query_embedding))::real as sim
    from public.chunks c
    where c.mode_min = any (allowed)
      and (ids is null or c.entity_ids && ids)
    order by c.embedding <=> match_chunks.query_embedding
    limit pool
  ),
  kw as (
    select c.key as ckey, ts_rank(c.tsv, tq, 32)::real as rnk
    from public.chunks c
    where tq is not null
      and c.tsv @@ tq
      and c.mode_min = any (allowed)
      and (ids is null or c.entity_ids && ids)
    order by rnk desc
    limit pool
  ),
  cand as (
    select coalesce(v.ckey, w.ckey) as ckey, v.sim, w.rnk
    from vec v
    full join kw w on w.ckey = v.ckey
  ),
  scored as (
    select c.key, c.source_id, c.section, c.mode_min, c.kind, c.entity_ids, c.text,
           coalesce(cand.sim, (1 - (c.embedding <=> match_chunks.query_embedding))::real) as s,
           coalesce(cand.rnk, case when tq is null then 0 else ts_rank(c.tsv, tq, 32) end)::real as r
    from cand
    join public.chunks c on c.key = cand.ckey
  )
  select scored.key, scored.source_id, scored.section, scored.mode_min, scored.kind,
         scored.entity_ids, scored.text, scored.s, scored.r,
         (match_chunks.w_vec * scored.s + match_chunks.w_text * scored.r)::real
  from scored
  order by 10 desc
  limit match_chunks.k;
end;
$$;

-- RLS deny-all (A9): no policies, no grants to client roles.
alter table public.sources      enable row level security;
alter table public.entities     enable row level security;
alter table public.entity_links enable row level security;
alter table public.aliases      enable row level security;
alter table public.chunks       enable row level security;

revoke all on table public.sources, public.entities, public.entity_links, public.aliases, public.chunks
  from anon, authenticated;
grant select, insert, update, delete on table
  public.sources, public.entities, public.entity_links, public.aliases, public.chunks
  to service_role;

revoke all on function public.match_chunks(extensions.halfvec, text, text, integer[], integer, real, real)
  from public, anon, authenticated;
grant execute on function public.match_chunks(extensions.halfvec, text, text, integer[], integer, real, real)
  to service_role;

notify pgrst, 'reload schema';
