import { z } from 'zod';
import { modes, type Mode } from '../../shared/content-schema.js';
import { createServiceClient } from '../db/service.js';

// Port of pipeline/resolver.py for player text (A7.1 step 3b). resolver.py
// matches one whole name; a player's sentence holds several, so this looks up
// every 1–4 word phrase and keeps the longest matches that don't overlap.

// Same as resolver.norm(), which built aliases.alias_norm.
export function norm(s: string) {
  return s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('&', ' and ')
    .replace(/['\u2019\u2018.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Function words never name an entity on their own ("he" is an alias of a comics
// character). A phrase may contain them but must not start or end with one.
const stop = new Set(
  `a about after again against all am an and any are as at be because been before being
  between both but by can could did do does doing done down during each few for from had has
  have having he her here hers herself him himself his how i if in into is it its itself just
  me more most my myself no nor not now of off on once only or other our ours out over own
  same she should so some such than that the their theirs them themselves then there these
  they this those through to too under until up very was we were what when where which while
  who whom why will with would you your yours yourself yourselves become became get got make
  made really think thought know say said tell told like also even ever still well way thing
  things much many first last time times people yes`.split(/\s+/),
);

export type Phrase = { text: string; start: number; end: number };

export function phrases(input: string, maxWords = 4, cap = 300): Phrase[] {
  // "Tony's" names Tony; resolver.norm() alone would make it "tonys".
  const words = norm(input.replace(/(\w)['\u2019]s\b/g, '$1')).split(' ').filter(Boolean);
  const out = new Map<string, Phrase>();
  for (let n = Math.min(maxWords, words.length); n >= 1; n--)
    for (let i = 0; i + n <= words.length; i++) {
      const slice = words.slice(i, i + n);
      if (stop.has(slice[0]) || stop.has(slice[n - 1])) continue;
      if (n === 1 && slice[0].length < 3) continue;
      const text = slice.join(' ');
      if (!out.has(text)) out.set(text, { text, start: i, end: i + n });
      if (out.size >= cap) return [...out.values()];
    }
  return [...out.values()];
}

export type Match = { alias: string; entityId: number; weight: number };
export type AliasRow = { alias_norm: string; entity_id: number; weight: number };

// Longest phrase first, then the strongest alias. A phrase inside an accepted one
// is dropped ("avengers vs x men" wins over "avengers" and "x men"). For each kept
// phrase, take entities within half the top weight, at most 3; at most 8 in all.
export function pick(found: Phrase[], rows: AliasRow[], perPhrase = 3, total = 8): Match[] {
  const byAlias = new Map<string, AliasRow[]>();
  for (const r of rows) byAlias.set(r.alias_norm, [...(byAlias.get(r.alias_norm) ?? []), r]);
  const hits = found
    .filter((p) => byAlias.has(p.text))
    .map((p) => ({
      p,
      rows: [...(byAlias.get(p.text) ?? [])].sort(
        (a, b) => b.weight - a.weight || a.entity_id - b.entity_id,
      ),
    }))
    .sort((a, b) => b.p.end - b.p.start - (a.p.end - a.p.start) || b.rows[0].weight - a.rows[0].weight);
  const taken: Phrase[] = [];
  const out = new Map<number, Match>();
  for (const { p, rows: list } of hits) {
    if (taken.some((t) => p.start < t.end && t.start < p.end)) continue;
    taken.push(p);
    const top = list[0].weight;
    for (const r of list.filter((r) => r.weight >= top / 2).slice(0, perPhrase))
      if (!out.has(r.entity_id) && out.size < total)
        out.set(r.entity_id, { alias: p.text, entityId: r.entity_id, weight: r.weight });
  }
  return [...out.values()];
}

const aliasRows = z.array(
  z.object({ alias_norm: z.string(), entity_id: z.int(), weight: z.coerce.number() }),
);

// Mode-aware: a mode sees aliases with mode_min ≤ mode (Easy is MCU only).
export async function resolveEntities(text: string, mode: Mode): Promise<Match[]> {
  const found = phrases(text);
  if (!found.length) return [];
  const allowed = modes.slice(0, modes.indexOf(mode) + 1);
  // PostgREST encodes the IN list into a URL. Keep even a 600-character
  // argument with many overlapping phrases below proxy request-line limits.
  const batches: string[][] = [];
  let size = 0;
  for (const p of found) {
    if (!size || size + p.text.length + 3 > 3000) {
      batches.push([]);
      size = 0;
    }
    batches[batches.length - 1].push(p.text);
    size += p.text.length + 3;
  }
  const rows = await Promise.all(batches.map(async (batch) => {
    const { data, error } = await createServiceClient()
      .from('aliases')
      .select('alias_norm,entity_id,weight')
      .in('alias_norm', batch)
      .in('mode_min', allowed)
      .order('weight', { ascending: false })
      .limit(1000);
    if (error) throw error;
    return aliasRows.parse(data);
  }));
  return pick(found, rows.flat());
}
