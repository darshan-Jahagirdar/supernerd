import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Topic } from '../../shared/content-schema.js';
import { content } from '../content/index.js';
import type { Gemini } from '../ai/gemini.js';
import { Meter } from '../ai/gemini.js';
import { citations, evidencePack, merge, norm, phrases, pick, retrieve, type Retrieved } from './index.js';
import type { MatchRow } from './retrieve.js';

it('normalizes like pipeline/resolver.py norm()', () => {
  expect(norm('Victor von Doom')).toBe('victor von doom');
  expect(norm('Spider-Man')).toBe('spider man');
  expect(norm('Dr. Strange')).toBe('dr strange');
  expect(norm('Darkhölme')).toBe('darkholme');
  expect(norm("O'Neil & Co")).toBe('oneil and co');
  expect(norm('Avengers vs. X-Men')).toBe('avengers vs x men');
});

it('builds candidate phrases without function words at the edges', () => {
  const found = phrases("Why did Bucky kill Tony's parents").map((p) => p.text);
  expect(found).toContain('bucky');
  expect(found).toContain('tony');
  expect(found).toContain('bucky kill tony');
  expect(found).not.toContain('tonys');
  expect(found).not.toContain('why');
  expect(found).not.toContain('did bucky');
  expect(phrases('he is in it')).toEqual([]);
});

it('keeps the longest non-overlapping alias and entities within half the top weight', () => {
  const found = phrases('Avengers vs. X-Men and Tony');
  const rows = [
    { alias_norm: 'avengers vs x men', entity_id: 1, weight: 5.7 },
    { alias_norm: 'avengers', entity_id: 2, weight: 22 },
    { alias_norm: 'x men', entity_id: 3, weight: 22 },
    { alias_norm: 'tony', entity_id: 10, weight: 4.6 },
    { alias_norm: 'tony', entity_id: 11, weight: 2.3 },
    { alias_norm: 'tony', entity_id: 12, weight: 2.2 },
  ];
  expect(pick(found, rows)).toEqual([
    { alias: 'avengers vs x men', entityId: 1, weight: 5.7 },
    { alias: 'tony', entityId: 10, weight: 4.6 },
    { alias: 'tony', entityId: 11, weight: 2.3 },
  ]);
  const many = Array.from({ length: 5 }, (_, i) => ({ alias_norm: 'tony', entity_id: i, weight: 1 }));
  expect(pick(phrases('tony'), many)).toHaveLength(3);
});

const row = (key: string, mode_min: MatchRow['mode_min'], score = 0.5): MatchRow => ({
  key,
  section: 's',
  mode_min,
  chunk_entity_ids: [],
  text: key,
  score,
});
it('puts entity matches first, fills to k, dedupes and drops rows above the mode', () => {
  const out = merge(
    [row('a', 'easy'), row('h', 'hard')],
    [row('b', 'easy', 0.9), row('a', 'easy'), row('c', 'easy')],
    'easy',
    3,
  );
  expect(out.map((r) => r.key)).toEqual(['a', 'b', 'c']);
});

// Simulated Supabase HTTP (PostgREST), as in server/run/api.test.ts.
const sources: Record<number, { label: string; url: string }> = {
  1: { label: 'Captain America: Civil War (2016)', url: 'https://marvelcinematicuniverse.fandom.com/wiki/Captain_America:_Civil_War' },
  2: { label: 'Uncanny X-Men #200 (1985)', url: 'https://marvel.fandom.com/wiki/Uncanny_X-Men_Vol_1_200' },
};
const library = [
  { key: 'k-easy', source_id: 1, mode_min: 'easy', text: 'Barnes killed the Starks.' },
  { key: 'k-hard', source_id: 2, mode_min: 'hard', text: 'Magneto on trial.' },
];
const calls: { path: string; body: Record<string, unknown>; query: URLSearchParams }[] = [];
async function upstream(url: RequestInfo | URL, options?: RequestInit) {
  const { pathname, searchParams: query } = new URL(String(url));
  const path = pathname.replace('/rest/v1/', '');
  const body = JSON.parse(String(options?.body ?? '{}'));
  calls.push({ path, body, query });
  const list = (param: string) => query.get(param)?.slice(4, -1).split(',') ?? [];
  switch (path) {
    case 'aliases':
      expect(query.get('mode_min')).toBe(query.get('mode_min')?.includes('hard') ? 'in.(easy,normal,hard)' : 'in.(easy)');
      return Response.json(
        list('alias_norm').includes('tony') ? [{ alias_norm: 'tony', entity_id: 7436, weight: 4.5 }] : [],
      );
    case 'rpc/match_chunks': {
      const allowed = body.mode === 'easy' ? ['easy'] : ['easy', 'normal', 'hard'];
      return Response.json(
        library
          .filter((c) => allowed.includes(c.mode_min))
          .map((c) => ({ ...c, section: 'Plot', chunk_entity_ids: [7436], score: 0.7 })),
      );
    }
    case 'chunks':
      return Response.json(
        library
          .filter((c) => list('key').includes(c.key))
          .map(({ key, mode_min, text, source_id }) => ({ key, mode_min, text, sources: sources[source_id] })),
      );
    default:
      throw new Error(`Unexpected upstream ${path}`);
  }
}
beforeEach(() => {
  calls.length = 0;
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service');
  vi.stubGlobal('fetch', vi.fn(upstream));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('returns a mode-filtered persona set and an all-mode judge set from one embedding', async () => {
  const meter = new Meter();
  const embedQuery = vi.fn(async (_text: string, m?: Meter) => {
    const usage = { tier: 'embedding' as const, model: 'm', inputTokens: 9, outputTokens: 0, costUsd: 1e-6 };
    m?.add(usage);
    return { vector: [0.6, 0.8], usage };
  });
  const gemini = { embedQuery, generate: vi.fn() } as unknown as Gemini;
  const out = await retrieve("Why did Bucky kill Tony's parents", 'easy', { gemini, meter });
  expect(embedQuery).toHaveBeenCalledTimes(1);
  expect(meter.total).toBe(1e-6);
  expect(out.entities).toEqual([{ alias: 'tony', entityId: 7436, weight: 4.5 }]);
  expect(out.persona.map((s: Retrieved) => s.mode)).toEqual(['easy']);
  expect(out.judge.map((s: Retrieved) => s.mode).sort()).toEqual(['easy', 'hard']);
  expect(out.persona[0].citation).toEqual({ key: 'k-easy', ...sources[1] });

  const rpc = calls.filter((c) => c.path === 'rpc/match_chunks').map((c) => c.body);
  expect(rpc).toHaveLength(4);
  for (const body of rpc) {
    expect(body).toMatchObject({ query_embedding: '[0.6,0.8]', k: content.config.retrieval.k });
    expect(body).toMatchObject({ w_vec: 0.7, w_text: 0.3 });
  }
  expect(rpc.filter((b) => b.mode === 'easy').map((b) => b.entity_ids)).toEqual([[7436], null]);
  expect(rpc.filter((b) => b.mode === 'hard')).toHaveLength(2);
});

it('maps keys to database citations and evidence packs, refusing out-of-mode keys', async () => {
  expect(await citations(['k-hard', 'k-easy'], 'hard')).toEqual([
    { key: 'k-hard', ...sources[2] },
    { key: 'k-easy', ...sources[1] },
  ]);
  await expect(citations(['k-hard'], 'easy')).rejects.toThrow('Unavailable evidence');
  await expect(citations(['missing'], 'hard')).rejects.toThrow('Unavailable evidence');
  const topic = { evidence: { easy: { boss: ['k-easy'], player: ['k-easy'] } } } as unknown as Topic;
  expect(await evidencePack(topic, 'easy', 'player')).toEqual([
    { citation: { key: 'k-easy', ...sources[1] }, text: 'Barnes killed the Starks.' },
  ]);
  expect(await evidencePack(topic, 'hard', 'boss')).toEqual([]);
});

it('overlaps aliases with one full-text embedding and bounds keyword work on long turns', async () => {
  const text = Array.from({ length: 80 }, (_, i) => `word${i}`).join(' ');
  let finish!: (result: { vector: number[] }) => void;
  const embedQuery = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
  const result = retrieve(text, 'easy', { gemini: { embedQuery } as unknown as Gemini });
  await vi.waitFor(() => expect(calls.filter((c) => c.path === 'aliases').length).toBeGreaterThan(2));
  expect(calls.every((c) => c.path === 'aliases' && c.query.toString().length < 3500)).toBe(true);
  expect(embedQuery).toHaveBeenCalledExactlyOnceWith(text, undefined);
  finish({ vector: [0.6, 0.8] });
  await result;
  const matches = calls.filter((c) => c.path === 'rpc/match_chunks');
  expect(matches.map((c) => c.body.mode).sort()).toEqual(['easy', 'hard']);
  for (const { body } of matches) expect(String(body.query_text).split(' ').length).toBeLessThanOrEqual(2);
});
