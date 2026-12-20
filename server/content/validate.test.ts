import { expect, it } from 'vitest';
import { contentSchema, type Content } from '../../shared/content-schema.js';
import { content } from './index.js';
import { validateContent, validateKeys } from './validate.js';

const anchors = new Set(content.souvenirs.map((s) => s.anchor));
it('requires every A10 file and rejects fake triples, invalid ranges and extra fields', () => {
  for (const name of Object.keys(content))
    expect(contentSchema.safeParse({ ...content, [name]: undefined }).success).toBe(false);
  const bad = structuredClone(content);
  bad.challenges.lauda.easy[0].claims[0].fake = true;
  bad.config.scoring.cracks.reverse();
  const result = contentSchema.safeParse({ ...bad, extra: true });
  expect(result.error?.issues).toHaveLength(3);
});
const mutations: ((c: Content) => void)[] = [
  (c) => {
    c.topics.easy[0].biases = [];
  },
  (c) => {
    c.biases.core[0].topics = [];
  },
  (c) => {
    c.souvenirs[0].anchor = 'missing';
  },
  (c) => {
    c.souvenirs[1].anchor = c.souvenirs[0].anchor;
  },
  (c) => {
    c.counters.hard[0].souvenirId = 'missing';
  },
  (c) => {
    c.boss.fallback = ['unknown'];
  },
  (c) => {
    c.lines.push(c.lines[0]);
  },
  (c) => {
    delete c.topics.easy[0].evidence.normal;
  },
];
it.each(mutations)('rejects broken references %#', (mutate) => {
  const bad = structuredClone(content);
  mutate(bad);
  expect(() => validateContent(bad, anchors)).toThrow();
});
it('rejects missing and out-of-mode keys even when used across multiple modes', () => {
  const keys = validateContent(content, anchors);
  const key = content.counters.easy[0].chunkKey;
  const found = new Map(keys);
  expect(keys.get(key)).toBe('easy');
  found.set(key, 'hard');
  expect(() => validateKeys(keys, found)).toThrow(key);
  found.delete(key);
  expect(() => validateKeys(keys, found)).toThrow(key);
});
