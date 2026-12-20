import { expect, it } from 'vitest';
import { modes } from '../../shared/content-schema.js';
import { content } from '../content/index.js';
import { selectRun } from './selection.js';

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
it('covers two distinct active rotating biases on distinct topics including Candela’s hint over 1,000 seeds per mode', () => {
  for (const [level, mode] of modes.entries()) {
    const topics = modes.slice(0, level + 1).flatMap((m) => content.topics[m]);
    const eligible = content.biases.rotating.filter((b) => b.modes.includes(mode)).map((b) => b.id);
    const hints = new Set<string>();
    let history: string[][] = [];
    for (let seed = 1; seed <= 1000; seed++) {
      const run = selectRun(content, mode, history.flat(), seeded(seed));
      const chosen = topics.filter((t) => run.topics.includes(t.id));
      expect(chosen).toHaveLength(5);
      expect(run.topics).toHaveLength(5);
      expect(new Set(run.active).size).toBe(3);
      expect(run.active).toHaveLength(3);
      expect(run.active.every((b) => eligible.includes(b))).toBe(true);
      expect(run.active).toContain(run.hint);
      expect(
        chosen.some(
          (t) =>
            t.biases.includes(run.hint) &&
            chosen.some(
              (other) =>
                other !== t && other.biases.some((b) => b !== run.hint && run.active.includes(b)),
            ),
        ),
      ).toBe(true);
      expect(run.counters.length).toBeGreaterThanOrEqual(4);
      expect(run.counters.length).toBeLessThanOrEqual(5);
      expect(new Set(run.counters).size).toBe(run.counters.length);
      hints.add(run.hint);
      history = [run.topics, ...history.slice(0, 1)];
    }
    expect(hints).toEqual(new Set(eligible));
  }
});
it('does not count two topics linked only to the same bias, and avoids the last two runs if feasible', () => {
  const c = structuredClone(content);
  c.biases.rotating = c.biases.rotating.slice(0, 3);
  const [a, b] = c.biases.rotating;
  c.topics.easy = Array.from({ length: 15 }, (_, i) => ({
    ...c.topics.easy[0],
    id: String(i),
    biases: [i === 14 ? b.id : a.id],
  }));
  const recent = c.topics.easy.slice(0, 10).map((t) => t.id);
  const run = selectRun(c, 'easy', recent, seeded(41));
  expect(run.topics.sort()).toEqual(['10', '11', '12', '13', '14']);
  c.topics.easy[14].biases = [a.id];
  expect(() => selectRun(c, 'easy', recent, seeded(41))).toThrow();
});
