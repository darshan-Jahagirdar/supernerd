-- 102_library_512_dims.sql · P05 · A8.5 storage fallback (owner's choice, 2026-12-20)
--
-- Measured on the 300-chunk sample, 768 dims projected to ≈ 450 MB against the 350 MB target,
-- so chunks.embedding drops to 512 dims. gemini-embedding-001 vectors are Matryoshka: the
-- API's 512-dim output equals the first 512 values of the 768-dim output, renormalized
-- (checked: cosine 1.00000). Existing rows are converted the same way, so nothing is
-- re-embedded. Safe to run again: on 512-dim rows the expression changes nothing.
--
-- Postgres rewrites the table and rebuilds its indexes (HNSW included) for the type change.
-- match_chunks needs no change: Postgres ignores the typmod on function arguments, so its
-- query_embedding parameter takes any halfvec. Queries must now be embedded at 512 dims.

alter table public.chunks
  alter column embedding type extensions.halfvec(512)
  using extensions.l2_normalize(extensions.subvector(embedding, 1, 512));

comment on column public.chunks.embedding is
  'gemini-embedding-001, RETRIEVAL_DOCUMENT, 512 dims (first 512 of 768, L2-normalized)';
comment on function public.match_chunks(extensions.halfvec, text, text, integer[], integer, real, real) is
  'Hybrid search (A8.3). query_embedding: gemini-embedding-001, RETRIEVAL_QUERY, 512 dims.';

notify pgrst, 'reload schema';
