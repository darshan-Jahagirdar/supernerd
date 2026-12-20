-- 103_library_computed_tsv.sql · P05 · keyword index without a stored tsvector
--
-- Owner decision, 2026-12-20 ("Switch to 320 MB"): with 512 dims (102) the stored tsv column
-- still projected to ≈ 385 MB against the 350 MB target. The stored tsvector cost ~1.06 KB per
-- chunk, so the keyword index is now a GIN expression index on the text itself, and
-- match_chunks ranks with the same expression so the planner uses that index.
-- Changes A8.3's chunk column list (owner-approved). Touches only P05's own library objects.
-- Safe to run again.

-- Load pgvector in this session so its hnsw.* settings are known before match_chunks'
-- SET clauses are checked (otherwise: "permission denied to set parameter hnsw.ef_search").
select extensions.vector_dims('[1]'::extensions.vector);

create index if not exists chunks_text_fts_gin
  on public.chunks using gin (to_tsvector('english'::regconfig, text));

-- Same signature, defaults and grants as 101; only the keyword expression changed.
-- query_embedding: gemini-embedding-001, RETRIEVAL_QUERY, 512 dims (102).
create or replace function public.match_chunks(
  query_embedding  extensions.halfvec(512),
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
    select c.key as ckey, ts_rank(to_tsvector('english'::regconfig, c.text), tq, 32)::real as rnk
    from public.chunks c
    where tq is not null
      and to_tsvector('english'::regconfig, c.text) @@ tq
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
           coalesce(cand.rnk, case when tq is null then 0 else ts_rank(to_tsvector('english'::regconfig, c.text), tq, 32) end)::real as r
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

drop index if exists public.chunks_tsv_gin;
alter table public.chunks drop column if exists tsv;

comment on function public.match_chunks(extensions.halfvec, text, text, integer[], integer, real, real) is
  'Hybrid search (A8.3). query_embedding: gemini-embedding-001, RETRIEVAL_QUERY, 512 dims. '
  'Keyword side: to_tsvector(''english'', text), served by chunks_text_fts_gin.';

notify pgrst, 'reload schema';
