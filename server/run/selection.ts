import { randomInt } from 'node:crypto';
import { modes, type Content, type Mode, type Topic } from '../../shared/content-schema.js';

type Random = () => number;
function shuffled<T>(items: T[], random: Random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function availableTopics(content: Content, mode: Mode) {
  return modes.slice(0, modes.indexOf(mode) + 1).flatMap((m) => content.topics[m]);
}

// Two distinct topics must match two distinct active biases. Reserve that
// pair before filling slots, minimizing repeats across all feasible pairs.
function chooseTopics(pool: Topic[], active: string[], recent: Set<string>) {
  if (pool.length < 5 || active.length !== 3) throw new Error('Insufficient debate pool');
  const freshFirst = [...pool].sort((a, b) => Number(recent.has(a.id)) - Number(recent.has(b.id)));
  let best: { topics: string[]; hint: string; repeats: number } | undefined;
  for (const first of freshFirst) {
    for (const hint of first.biases.filter((id) => active.includes(id))) {
      for (const second of freshFirst) {
        if (first === second || !second.biases.some((id) => id !== hint && active.includes(id)))
          continue;
        const topics = [first, second, ...freshFirst.filter((t) => t !== first && t !== second)]
          .slice(0, 5)
          .map((t) => t.id);
        const repeats = topics.filter((id) => recent.has(id)).length;
        if (!best || repeats < best.repeats) best = { topics, hint, repeats };
        if (!repeats) return best;
      }
    }
  }
  if (!best) throw new Error('No eligible debate');
  return best;
}

export function selectRun(
  content: Content,
  mode: Mode,
  recent: string[],
  random: Random = () => randomInt(2 ** 32) / 2 ** 32,
) {
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  const active = shuffled(
    content.biases.rotating.filter((b) => b.modes.includes(mode)),
    random,
  )
    .slice(0, 3)
    .map((b) => b.id);
  const { topics, hint } = chooseTopics(
    shuffled(availableTopics(content, mode), random),
    active,
    new Set(recent),
  );
  const { lauda, tersa, candela } = content.challenges;
  const counters = shuffled(content.counters[mode], random)
    .slice(0, pick([4, 5]))
    .map((c) => c.id);
  return {
    active,
    hint,
    topics: shuffled(topics, random),
    counters,
    lauda: pick(lauda[mode]).id,
    tersa: pick(tersa[mode]).id,
    candela: pick(candela[mode]).id,
  };
}
export type Selection = ReturnType<typeof selectRun>;
