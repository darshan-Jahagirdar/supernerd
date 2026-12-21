import { z } from 'zod';
import { modes, modeSchema, type Mode, type Topic } from '../../shared/content-schema.js';
import { content } from '../content/index.js';
import { createServiceClient } from '../db/service.js';
import type { Snippet } from '../ai/contracts.js';
import { createGemini, type Gemini, type Meter } from '../ai/gemini.js';
import { phrases, resolveEntities, type Match } from './aliases.js';
import { citations, snippets } from './citations.js';

export type Retrieved = Snippet & { mode: Mode; section: string; score: number };

// source_id is left out on purpose: sources.id is a 60-bit integer, which a JSON
// number can't carry exactly in JS. Citations are joined through the chunk key.
const matchRow = z.object({
  key: z.string(),
  section: z.string(),
  mode_min: modeSchema,
  chunk_entity_ids: z.array(z.int()),
  text: z.string(),
  score: z.coerce.number(),
});
export type MatchRow = z.infer<typeof matchRow>;

// match_chunks (A8.3) with the service role. halfvec(512) is sent as its text form.
export async function matchChunks(
  vector: number[],
  text: string,
  mode: Mode,
  entityIds: number[] | null,
  k: number,
): Promise<MatchRow[]> {
  const { vector: wVec, text: wText } = content.config.retrieval;
  const { data, error } = await createServiceClient().rpc('match_chunks', {
    query_embedding: `[${vector.join(',')}]`,
    query_text: text,
    mode,
    entity_ids: entityIds?.length ? entityIds : null,
    k,
    w_vec: wVec,
    w_text: wText,
  });
  if (error) throw error;
  return z.array(matchRow).parse(data);
}

// Rows that match a named entity come first, then the best plain rows fill up
// to k. Rows above the mode are dropped even if the database returned them.
export function merge(byEntity: MatchRow[], plain: MatchRow[], mode: Mode, k: number) {
  const seen = new Set<string>();
  const out: MatchRow[] = [];
  for (const r of [...byEntity, ...plain]) {
    if (seen.has(r.key) || modes.indexOf(r.mode_min) > modes.indexOf(mode)) continue;
    seen.add(r.key);
    out.push(r);
    if (out.length === k) break;
  }
  return out;
}

async function search(vector: number[], text: string, mode: Mode, k: number, entities: Match[]) {
  const ids = entities.map((e) => e.entityId);
  const [byEntity, plain] = await Promise.all([
    ids.length ? matchChunks(vector, text, mode, ids, k) : Promise.resolve([]),
    matchChunks(vector, text, mode, null, k),
  ]);
  const rows = merge(byEntity, plain, mode, k);
  const cited = await citations(
    rows.map((r) => r.key),
    mode,
  );
  const snippets: Retrieved[] = rows.map((r, i) => ({
    citation: cited[i],
    text: r.text,
    mode: r.mode_min,
    section: r.section,
    score: r.score,
  }));
  return { entities, snippets };
}

export type Retrieval = {
  entities: Match[];
  // Mode-filtered (mode_min ≤ mode). The only set the persona may see.
  persona: Retrieved[];
  // The same query across every mode, for the judge alone, so a true
  // out-of-mode citation from the player can be verified (A7.1 step 3c).
  judge: Retrieved[];
};

// A7.1 step 3 (b) and (c): one query embedding, two retrieval sets.
export async function retrieve(
  text: string,
  mode: Mode,
  opts: { gemini?: Gemini; meter?: Meter; k?: number } = {},
): Promise<Retrieval> {
  const k = opts.k ?? content.config.retrieval.k;
  const all = modes[modes.length - 1];
  // Start both mode-aware alias lookups alongside the single paid embedding.
  // If an alias lookup fails, still await the embedding so the meter is complete.
  const aliases = resolveEntities(text, mode);
  const [embedding, local, global] = await Promise.allSettled([
    (opts.gemini ?? createGemini()).embedQuery(text, opts.meter),
    aliases,
    mode === all ? aliases : resolveEntities(text, all),
  ]);
  if (embedding.status === 'rejected') throw embedding.reason;
  if (local.status === 'rejected') throw local.reason;
  if (global.status === 'rejected') throw global.reason;

  // Migration 104 expands every combination of keyword terms (255 at eight,
  // only three at two). Keep full text for semantic search and entity resolution.
  const keywords = phrases(text, 1, 2).map((p) => p.text).join(' ');
  const { vector } = embedding.value;
  const filtered = search(vector, keywords, mode, k, local.value);
  const [persona, judge] = await Promise.all([
    filtered,
    mode === all ? filtered : search(vector, keywords, all, k, global.value),
  ]);
  return { entities: persona.entities, persona: persona.snippets, judge: judge.snippets };
}

// A7.1 step 3 (a): the topic's curated evidence for this mode and side (A8.4).
export async function evidencePack(topic: Topic, mode: Mode, side: 'boss' | 'player') {
  return snippets(topic.evidence[mode]?.[side] ?? [], mode);
}
