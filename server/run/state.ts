import type { z } from 'zod';
import type { api } from '../../shared/api.js';
import type { Gate, Mode } from '../../shared/content-schema.js';
import type { Selection } from './selection.js';

export type Turn = z.infer<(typeof api)['POST /api/run/turn']['request']>;
export type Reply = z.infer<(typeof api)['POST /api/run/turn']['response']>;
export type Inspect = z.infer<(typeof api)['POST /api/run/inspect']['request']>;
export type Choice = z.infer<(typeof api)['POST /api/run/counter']['request']>;
export type Outcome = 'thrown_out' | 'win';
export type Run = {
  id: string;
  mode: Mode;
  stage: Gate | 'hall' | 'debate' | 'counter' | Outcome;
  seq: number;
  cards_held: string[];
  ego: number;
  result: Outcome | 'playtest' | null;
  secrets: Selection & {
    throne?: { hand: string[]; usd: number };
    listening?: boolean;
    called: string[];
    previous?: string;
    turn: number;
    lastClaim: string;
    attack: number;
    deadline: number;
    hits: number;
  };
};
export type Journal = {
  stage: string;
  input_text: string;
  verdict: unknown;
  deltas: unknown;
  response: Reply;
  usage: { inputTokens: number; outputTokens: number; elapsedMs?: number; search?: 'skipped' | 'ok' | 'failed' };
  cost_usd: number;
};
export class RunError extends Error {
  constructor(
    message: string,
    readonly status = 409,
  ) {
    super(message);
  }
}
export function finish(run: Run, outcome: Outcome) {
  run.stage = outcome;
  run.result = outcome;
  return outcome;
}
