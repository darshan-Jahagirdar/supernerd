import { gates, modes, type Content, type Mode } from '../../shared/content-schema.js';
import { availableTopics } from '../run/selection.js';

function index<T extends { id: string }>(items: T[], label: string) {
  const map = new Map(items.map((i) => [i.id, i]));
  if (map.size !== items.length) throw new Error(`Duplicate ID in ${label}`);
  return map;
}
export function validateContent(c: Content, anchors: Set<string>) {
  const chunks = new Map<string, Mode>();
  function requireKey(key: string, mode: Mode) {
    const existing = chunks.get(key);
    if (!existing || modes.indexOf(mode) < modes.indexOf(existing)) chunks.set(key, mode);
  }
  const lines = index(c.lines, 'lines');
  function checkLine(id: string, speaker?: string) {
    if (!lines.has(id) || (speaker && lines.get(id)?.speaker !== speaker))
      throw new Error(`Invalid line ${id}`);
  }
  for (const id of [
    ...Object.values(c.boss.keyLines),
    ...c.boss.fallback,
    ...Object.values(c.boss.reactions).flat(),
  ])
    checkLine(id, 'boss');
  for (const gate of gates) {
    const keeper = c.gatekeepers[gate];
    for (const id of [...keeper.pass, ...keeper.fail]) checkLine(id, gate);
  }
  if (c.gatekeepers.candela.hintTemplates.some((t) => !t.includes('{tell}')))
    throw new Error('Missing {tell} in hint');
  const topics = index(availableTopics(c, 'hard'), 'topics');
  const biases = index([...c.biases.core, ...c.biases.rotating], 'biases');
  for (const b of biases.values()) {
    for (const id of b.topics)
      if (!topics.get(id)?.biases.includes(b.id))
        throw new Error(`Broken topic link ${b.id} → ${id}`);
    for (const mode of modes) {
      if (
        b.modes.includes(mode) !== Boolean(b.criteria[mode]) ||
        (c.biases.core.includes(b) && !b.modes.includes(mode))
      )
        throw new Error(`Invalid criteria ${b.id} ${mode}`);
    }
  }
  const items = index(c.souvenirs, 'souvenirs');
  const used = new Set<string>();
  for (const s of items.values()) {
    if (
      !anchors.has(s.anchor) ||
      used.has(s.anchor) ||
      s.sealed !== s.anchor.startsWith('anchor_relic_')
    )
      throw new Error(`Invalid anchor ${s.anchor}`);
    used.add(s.anchor);
    if (s.sealed) checkLine(s.line);
    for (const id of s.topics) if (!topics.has(id)) throw new Error(`Invalid card link ${id}`);
  }
  for (const mode of modes) {
    for (const gate of gates) index<{ id: string }>(c.challenges[gate][mode], `${gate} ${mode}`);
    const pool = availableTopics(c, mode);
    for (const t of pool) {
      const evidence = t.evidence[mode];
      if (!evidence) throw new Error(`Missing evidence ${t.id} ${mode}`);
      for (const key of [...evidence.boss, ...evidence.player]) requireKey(key, mode);
      for (const id of t.biases) {
        const b = biases.get(id);
        if (!b?.topics.includes(t.id) || !b.modes.includes(mode))
          throw new Error(`Broken bias link ${t.id} → ${id}`);
      }
    }
    for (const t of topics.values())
      if (!pool.includes(t) && t.evidence[mode]) throw new Error(`Out-of-mode evidence ${t.id}`);
    const candidates = c.biases.rotating.filter((b) => b.modes.includes(mode));
    if (pool.length < 5 || candidates.length < 3) throw new Error(`Insufficient pool ${mode}`);
    // Any triple can be drawn. Reject content that could strand a run.
    for (const [i, a] of candidates.entries())
      for (const [j, b] of candidates.entries()) {
        if (j <= i) continue;
        for (const d of candidates.slice(j + 1)) {
          const links = [a, b, d].map((bias) => pool.filter((t) => bias.topics.includes(t.id)));
          if (links.filter((l) => l.length).length < 2 || new Set(links.flat()).size < 2)
            throw new Error(`No distinct topic chances ${mode}`);
        }
      }
    for (const s of items.values())
      if (!s.sealed && s.cards?.[mode]) requireKey(s.cards[mode].chunkKey, mode);
    for (const attack of index(c.counters[mode], `counters ${mode}`).values()) {
      if (items.get(attack.souvenirId)?.sealed !== false)
        throw new Error(`Invalid attack ${attack.id}`);
      requireKey(attack.chunkKey, mode);
    }
  }
  return chunks;
}
export function validateKeys(required: Map<string, Mode>, found: Map<string, Mode>) {
  for (const [key, mode] of required) {
    const min = found.get(key);
    if (!min || modes.indexOf(min) > modes.indexOf(mode))
      throw new Error(`Missing or out-of-mode chunk ${key} for ${mode}`);
  }
}
