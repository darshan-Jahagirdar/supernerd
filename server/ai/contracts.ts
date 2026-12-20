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
export type Snippet = { citation: Citation; text: string };
export type DebateInput = {
  mode: Mode;
  topic: Topic;
  lastClaim: string;
  text: string;
  biases: Bias[];
  cards: Snippet[];
  snippets: Snippet[];
};
type Challenge = Content['challenges'];
export type GateInput = { mode: Mode; text: string; rubric: string } & {
  [G in Gate]: { gate: G; challenge: Challenge[G][Mode][number]; previous?: string };
}[Gate];

export interface Judge {
  gate(input: GateInput): Promise<boolean>;
  debate(input: DebateInput): Promise<Verdict>;
}
export interface Persona {
  gate(input: GateInput, passed: boolean): Promise<string>;
  debate(
    input: DebateInput,
    verdict: Verdict,
    reactions: Reaction[],
  ): Promise<{
    reply: string;
    cited_keys: string[];
    tone: string;
  }>;
}
