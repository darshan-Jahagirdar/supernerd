-- 104_library_match_speed.sql · P05 · keep match_chunks inside the API's 8 s statement timeout
--
-- After 103 the keyword side had no stored tsvector, so ranking an OR query re-tokenized
-- every matching row: "Bucky kill Tony parents" matched ~20k chunks and took 7.5 s on the
-- server (the API role times out at 8 s). Requiring every word took ~10 ms but often found
-- nothing. Now the keyword candidates are the rows matching as many of the query's words as
-- possible (all of them, then all but one, …), capped at 500 rows. Only those are ranked, with
-- ts_rank over the full OR query. The score formula (A8.3) is unchanged.
-- Touches only P05's own library objects. Safe to run again.

-- Load pgvector so match_chunks' hnsw.* SET clauses are accepted (see 103).
select extensions.vector_dims('[1]'::extensions.vector);

-- tsquery matching rows that contain at least m of the given lexemes:
-- the OR of every m-sized AND combination. Callers keep lexemes to ≤ 8 (≤ 70 combinations).
create or replace function public.library_min_terms_query(lexemes text[], m integer)
returns tsquery
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  with recursive combo (last, terms, n) as (
    select i, array[lexemes[i]], 1
    from generate_subscripts(lexemes, 1) i
    union all
    select j, c.terms || lexemes[j], c.n + 1
    from combo c, generate_subscripts(lexemes, 1) j
    where j > c.last and c.n < m
  )
  select string_agg(
           '(' || (select string_agg('''' || replace(t, '''', '''''') || '''', ' & ')
                   from unnest(c.terms) t) || ')',
           ' | ')::tsquery
  from combo c
  where c.n = m
$$;

revoke all on function public.library_min_terms_query(text[], integer) from public, anon, authenticated;
grant execute on function public.library_min_terms_query(text[], integer) to service_role;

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
  key               text,
  source_id         bigint,
  section           text,
  mode_min          text,
  kind              text,
  chunk_entity_ids  integer[],
  text              text,
  similarity        real,
  text_rank         real,
  score             real
)
language plpgsql
stable
set search_path = public, extensions, pg_temp
set hnsw.ef_search = 100
set hnsw.iterative_scan = relaxed_order
as $$
#variable_conflict use_column
declare
  cap      constant integer := 500;     -- most keyword candidates that get ranked
  allowed  text[];
  lex      text[];
  tq       tsquery;                     -- OR of all query words, for ranking
  kq       tsquery;                     -- the stricter query that picks keyword candidates
  q        tsquery;
  cnt      integer;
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

  -- The query's distinct lexemes, first 8 in order of appearance.
  select array_agg(lexeme order by first_pos) into lex
  from (
    select u.lexeme, min(p) as first_pos
    from unnest(to_tsvector('english'::regconfig, coalesce(match_chunks.query_text, ''))) u,
         unnest(u.positions) p
    group by u.lexeme
    order by min(p)
    limit 8
  ) s;

  if lex is not null then
    tq := library_min_terms_query(lex, 1);
    -- Most words first; stop at the first level with enough rows, or before one with too many.
    for m in reverse cardinality(lex)..1 loop
      q := library_min_terms_query(lex, m);
      select count(*) into cnt from (
        select 1 from public.chunks c
        where to_tsvector('english'::regconfig, c.text) @@ q
          and c.mode_min = any (allowed)
          and (ids is null or c.entity_ids && ids)
        limit cap + 1
      ) s;
      if cnt > cap then
        if kq is null then kq := q; end if;   -- even the strictest level is broad: take cap rows
        exit;
      end if;
      if cnt > 0 then kq := q; end if;
      exit when cnt >= pool;
    end loop;
  end if;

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
  kw_rows as (
    select c.key as ckey, c.text as ctext
    from public.chunks c
    where kq is not null
      and to_tsvector('english'::regconfig, c.text) @@ kq
      and c.mode_min = any (allowed)
      and (ids is null or c.entity_ids && ids)
    limit cap
  ),
  kw as (
    select r.ckey, ts_rank(to_tsvector('english'::regconfig, r.ctext), tq, 32)::real as rnk
    from kw_rows r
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
           coalesce(cand.rnk, case when tq is null then 0
                                   else ts_rank(to_tsvector('english'::regconfig, c.text), tq, 32) end)::real as r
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

revoke all on function public.match_chunks(extensions.halfvec, text, text, integer[], integer, real, real)
  from public, anon, authenticated;
grant execute on function public.match_chunks(extensions.halfvec, text, text, integer[], integer, real, real)
  to service_role;

comment on function public.match_chunks(extensions.halfvec, text, text, integer[], integer, real, real) is
  'Hybrid search (A8.3). query_embedding: gemini-embedding-001, RETRIEVAL_QUERY, 512 dims. '
  'Keyword side: to_tsvector(''english'', text) via chunks_text_fts_gin; candidates = rows '
  'matching the most query words (≤ 500), ranked by ts_rank over all words.';

notify pgrst, 'reload schema';
