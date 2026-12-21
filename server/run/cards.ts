import { content, line } from '../content/index.js';
import { citations } from '../library/citations.js';
import { RunError, type Run, type Inspect } from './state.js';

function souvenir(id: string) {
  const item = content.souvenirs.find((s) => s.id === id);
  if (!item) throw new RunError('unknown_souvenir', 400);
  return item;
}
export async function inspect(run: Run, { souvenirId, dropCardId, preview }: Inspect) {
  if (run.stage !== 'hall') throw new RunError('wrong_stage');
  const item = souvenir(souvenirId);
  const held = run.cards_held;
  const blurb = { speaker: 'system' as const, text: item.blurb };
  const card = !item.sealed && item.cards?.[run.mode];
  if (dropCardId && (preview || !held.includes(dropCardId) || held.includes(item.id) || !card))
    throw new RunError('invalid_swap');
  if (item.sealed) return { line: line(item.line) };
  if (!card) return { line: blurb };
  if (dropCardId) held.splice(held.indexOf(dropCardId), 1);
  if (!preview && !held.includes(item.id)) {
    if (held.length >= 4) throw new RunError('hand_full');
    held.push(item.id);
  }
  const { text, chunkKey } = card;
  return {
    line: blurb,
    card: { id: item.id, title: item.name, text, citations: await citations([chunkKey], run.mode) },
  };
}
export async function play(run: Run, ids: string[], topic: string) {
  if (new Set(ids).size !== ids.length || ids.some((id) => !run.cards_held.includes(id)))
    throw new RunError('invalid_cards');
  const cards = ids.map((id) => {
    const item = souvenir(id);
    const card = !item.sealed && item.cards?.[run.mode];
    if (!card) throw new RunError('invalid_cards');
    return { ...card, relevant: item.topics.includes(topic) };
  });
  const sources = await citations(
    cards.map((card) => card.chunkKey),
    run.mode,
  );
  run.cards_held = run.cards_held.filter((id) => !ids.includes(id));
  return {
    relevant: cards.some((c) => c.relevant),
    cards: cards.map(({ text }, i) => ({ text, citation: sources[i] })),
  };
}
