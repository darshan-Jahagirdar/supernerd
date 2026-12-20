import { z } from 'zod';
import { citationSchema, type Citation } from '../../shared/api.js';
import { modes, modeSchema, type Mode } from '../../shared/content-schema.js';
import { createServiceClient } from '../db/service.js';
import type { Snippet } from '../ai/contracts.js';

// Citations come from the database, never from a model (A8.6). A label is built
// from DB metadata in P05, e.g. "Captain America: Civil War (2016)" or
// "Uncanny X-Men #200 (1985)"; the URL is the wiki page.

const source = citationSchema.omit({ key: true });
const row = z.object({ key: z.string(), mode_min: modeSchema, sources: source });
const rowWithText = row.extend({ text: z.string() });
const allows = (mode: Mode, min: Mode) => modes.indexOf(min) <= modes.indexOf(mode);

async function chunks<T extends z.ZodType<{ key: string; mode_min: Mode }>>(
  keys: string[],
  columns: string,
  schema: T,
) {
  const { data, error } = await createServiceClient()
    .from('chunks')
    .select(`${columns},sources!inner(label,url)`)
    .in('key', keys);
  if (error) throw error;
  return z.array(schema).parse(data);
}

function inOrder<R extends { key: string; mode_min: Mode }>(keys: string[], rows: R[], mode: Mode) {
  return keys.map((key) => {
    const found = rows.find((r) => r.key === key && allows(mode, r.mode_min));
    if (!found) throw new Error('Unavailable evidence');
    return found;
  });
}

// Keys → {key, label, url}, in the given order. Every key must exist and be
// allowed in the mode, or nothing is returned.
export async function citations(keys: string[], mode: Mode): Promise<Citation[]> {
  if (!keys.length) return [];
  const rows = await chunks(keys, 'key,mode_min', row);
  return inOrder(keys, rows, mode).map((r) => citationSchema.parse({ key: r.key, ...r.sources }));
}

// Keys → snippets (citation + chunk text) for the judge and persona prompts.
export async function snippets(keys: string[], mode: Mode): Promise<Snippet[]> {
  if (!keys.length) return [];
  const rows = await chunks(keys, 'key,mode_min,text', rowWithText);
  return inOrder(keys, rows, mode).map((r) => ({
    citation: citationSchema.parse({ key: r.key, ...r.sources }),
    text: r.text,
  }));
}
