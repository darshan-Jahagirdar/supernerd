import { z } from 'zod';
import type { Bias, Content, Gate, Mode, Reaction, Topic } from '../../shared/content-schema.js';
import type { Citation } from '../../shared/api.js';

const mark = z.int().min(0).max(3);
export const verdictSchema = z.strictObject({
  evidence: mark,
  rebuttal: mark,
  logic: mark,
  fact_error: z.boolean(),
  stance: z.enum(['opposed', 'agree', 'off_topic', 'empty']),
  callout_bias_id: z.string().nullable(),
  callout_reason: z.string(),
  best_quote: z.string(),
});
export type Verdict = z.infer<typeof verdictSchema>;
// mode: the snippet's mode_min, when known. Evidence packs and cards are always
// allowed in the run's mode; the judge's verification set may hold any mode.
export type Snippet = { citation: Citation; text: string; mode?: Mode };
export type DebateInput = {
  mode: Mode;
  topic: Topic;
  lastClaim: string;
  text: string;
  // Every bias of the mode, unmarked. The judge returns the id the player targets;
  // the server alone knows which are active (a wrong one plays "projecting").
  biases: Bias[];
  // Core plus this run's active rotating biases: the persona acts them out.
  acted: Bias[];
  cards: Snippet[];
  // Mode-filtered (mode_min ≤ mode): the boss's evidence pack and entity retrieval.
  // The persona may see and cite only these and the cards.
  snippets: Snippet[];
  // Judge only: the player's evidence pack and the same query across every mode,
  // so a true out-of-mode citation can be recognised (A7.1 step 3c).
  verify: Snippet[];
};
type Challenge = Content['challenges'];
export type GateInput = { mode: Mode; text: string; rubric: string; snippets?: Snippet[] } & {
  [G in Gate]: { gate: G; challenge: Challenge[G][Mode][number]; previous?: string };
}[Gate];

export type PersonaReply = { reply: string; cited_keys: string[]; tone: string };

export interface Judge {
  gate(input: GateInput): Promise<boolean>;
  debate(input: DebateInput): Promise<Verdict>;
}
export interface Persona {
  gate(input: GateInput, passed: boolean): Promise<string>;
  debate(input: DebateInput, verdict: Verdict, reactions: Reaction[]): Promise<PersonaReply>;
}
// Fills the snippets a turn needs (A7.1 step 3). The mock fills none.
export interface Retriever {
  debate(input: DebateInput): Promise<DebateInput>;
  gate(input: GateInput): Promise<GateInput>;
}
