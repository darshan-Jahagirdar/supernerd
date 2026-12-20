import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { modeSchema, type Mode } from '../../shared/content-schema.js';
import { createServiceClient } from '../db/service.js';
import { content } from './index.js';
import { validateContent, validateKeys } from './validate.js';

// Read only the GLB's JSON chunk, without loading a renderer.
const glb = readFileSync('public/assets/world/greybox.glb');
const { nodes } = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))) as {
  nodes: { name?: string }[];
};
const anchors = new Set(
  nodes.flatMap(({ name }) => (name && /^anchor_(souvenir|relic)_/.test(name) ? [name] : [])),
);
const required = validateContent(content, anchors);
console.log('Content schemas, cross-references and world anchors passed.');

async function checkLibrary() {
  if (!process.env.VITE_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false;
  const db = createServiceClient();
  const keys = [...required.keys()];
  const found = new Map<string, Mode>();
  for (let i = 0; i < keys.length; i += 80) {
    const { data, error, status } = await db
      .from('chunks')
      .select('key,mode_min')
      .in('key', keys.slice(i, i + 80));
    if (error && status === 0) return false;
    if (error) throw new Error(`Library query failed, HTTP ${status}`);
    for (const row of z.array(z.object({ key: z.string(), mode_min: modeSchema })).parse(data))
      found.set(row.key, row.mode_min);
  }
  validateKeys(required, found);
  console.log(`Verified ${keys.length} unique chunk keys and modes in Supabase.`);
  return true;
}
if (!(await checkLibrary()))
  console.warn('Warning: offline or unconfigured. Skipped Supabase chunk verification.');
