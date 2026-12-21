import { content } from '../content/index.js';
import { evidencePack, retrieve } from '../library/retrieve.js';
import type { DebateInput, GateInput, Judge, Persona, Retriever, Snippet } from './contracts.js';
import { createGemini, type Gemini, Meter } from './gemini.js';
import { MockJudge, MockPersona } from './mock.js';
import { GeminiJudge, GeminiPersona } from './real.js';

export { Meter };
export type Provider = 'gemini' | 'mock';
export type Ai = { provider: Provider; judge: Judge; persona: Persona; retriever: Retriever };

// AI_PROVIDER overrides content/config.json → provider. Tests run on "mock".
export function provider(): Provider {
  const env = process.env.AI_PROVIDER?.trim();
  return env === 'mock' || env === 'gemini' ? env : content.config.provider;
}

function unique(items: Snippet[]) {
  const seen = new Set<string>();
  return items.filter((s) => !seen.has(s.citation.key) && seen.add(s.citation.key));
}
// Fewer than three words ("3", "Steve Rogers") carry nothing worth retrieving.
const worthSearching = (text: string) => text.trim().split(/\s+/).length >= 3;

// A library outage costs a turn its snippets, not the turn: the judge and persona
// still run (with less to go on), and the failure is logged without details.
async function orNothing<T>(work: Promise<T>, empty: T, what: string): Promise<T> {
  try {
    return await work;
  } catch {
    console.error(`retrieval failed: ${what}`);
    return empty;
  }
}

// A7.1 step 3: (a) evidence packs, (b) mode-filtered retrieval for the persona,
// (c) every-mode retrieval for the judge alone. (d) cards arrive from the engine.
export class LibraryRetriever implements Retriever {
  constructor(
    private readonly meter: Meter,
    private readonly gemini: Gemini = createGemini(),
  ) {}
  async debate(input: DebateInput): Promise<DebateInput> {
    const { topic, mode, text } = input;
    const [boss, player, found] = await Promise.all([
      orNothing(evidencePack(topic, mode, 'boss'), [], 'evidence pack'),
      orNothing(evidencePack(topic, mode, 'player'), [], 'evidence pack'),
      worthSearching(text)
        ? orNothing(retrieve(text, mode, { gemini: this.gemini, meter: this.meter }), null, 'search')
        : null,
    ]);
    if (worthSearching(text)) this.meter.search = found ? 'ok' : 'failed';
    return {
      ...input,
      snippets: unique([...boss.map((s) => ({ ...s, mode })), ...(found?.persona ?? [])]),
      verify: unique([...player.map((s) => ({ ...s, mode })), ...(found?.judge ?? [])]),
    };
  }
  async gate(input: GateInput): Promise<GateInput> {
    if (!worthSearching(input.text)) return input;
    const found = await orNothing(
      retrieve(input.text, input.mode, { gemini: this.gemini, meter: this.meter }),
      null,
      'search',
    );
    return { ...input, snippets: found?.judge ?? [] };
  }
}
class NoRetriever implements Retriever {
  async debate(input: DebateInput) {
    return input;
  }
  async gate(input: GateInput) {
    return input;
  }
}

// One set per turn, so every model call of the turn lands on the same meter.
export function createAi(meter: Meter, which: Provider = provider()): Ai {
  if (which === 'mock')
    return { provider: which, judge: new MockJudge(), persona: new MockPersona(), retriever: new NoRetriever() };
  const gemini = createGemini();
  return {
    provider: which,
    judge: new GeminiJudge(meter, gemini),
    persona: new GeminiPersona(meter, gemini),
    retriever: new LibraryRetriever(meter, gemini),
  };
}
