import type { z } from 'zod';
import { api } from '../../shared/api.js';
import { authenticated, json } from '../auth/index.js';
import { content, line } from '../content/index.js';
import { loadRun, recentTopics, replay, saveRun, startRun } from '../db/runs.js';
import { Meter } from '../ai/gemini.js';
import { checkSpend, recordSpend, withTurn } from '../limits/index.js';
import { inspect } from './cards.js';
import { counter } from './counter.js';
import { advance, begin } from './engine.js';
import { RunError, type Run, type Journal } from './state.js';

const start = api['POST /api/run/start'];
const turn = api['POST /api/run/turn'];
const look = api['POST /api/run/inspect'];
const attack = api['POST /api/run/counter'];

export function route<T>(
  schema: z.ZodType<T>,
  work: (user: string, input: T, receivedAt: number) => Promise<Response>,
) {
  return authenticated(async (request, user, _me, receivedAt) => {
    if (
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
    )
      return json({ error: 'expected_json' }, 415);
    const input = schema.safeParse(await request.json().catch(() => null));
    if (!input.success) return json({ error: 'invalid_request' }, 400);
    try {
      return await work(user, input.data, receivedAt);
    } catch (error) {
      if (error instanceof RunError) return json({ error: error.message }, error.status);
      throw error;
    }
  });
}

// A spend-record failure must not cost the player a turn that is already paid for;
// it is logged (no details) and the next turn's record still counts its own cost.
async function record(usd: number) {
  if (!(usd > 0)) return;
  try {
    await recordSpend(usd);
  } catch {
    console.error('spend record failed');
  }
}

export const postStart = route(start.request, async (user, { mode }) => {
  // A7.4: past the daily budget, new runs get the in-character refusal.
  if (!(await checkSpend())) return json({ error: 'budget', line: line('boss-resting-01') }, 503);
  const { run, lines } = begin(mode, await recentTopics(user));
  const runsLeft = await startRun(user, run, content.config.caps.runs);
  if (runsLeft === null) throw new RunError('run_limit', 429);
  return json(start.response.parse({ runId: run.id, stage: run.stage, lines, runsLeft }));
});

async function change(
  user: string,
  id: string,
  work: (run: Run) => Promise<{ response: unknown; journal?: Journal }>,
  seq?: number,
  throne = false,
) {
  const locked = await withTurn(user, id, async (token) => {
    const run = await loadRun(user, id);
    if (Boolean(run.secrets.throne) !== throne) throw new RunError('wrong_stage');
    if (seq !== undefined && seq < run.seq) return null;
    const { response, journal } = await work(run);
    if (!(await saveRun(user, token, run, journal ?? null))) throw new RunError('stale_run');
    return json(response);
  });
  if (locked.acquired && locked.value) return locked.value;
  // A completed run cannot acquire another lease. Replays still require ownership.
  if (seq !== undefined) {
    const stored = await replay(user, id, seq);
    if (stored) return json(turn.response.parse(stored));
  }
  throw new RunError('run_unavailable');
}

export function turnRoute(throne = false) {
  return route(turn.request, async (user, input, receivedAt) => {
    let measured: { usd: number; runUsd: number; search: Meter['search'] } | undefined;
    const result = await change(
      user,
      input.runId,
      async (run) => {
        // Owner decision (2026-12-20, A7.4): once the daily budget is spent, only new
        // runs and library questions are refused. A run in progress may finish.
        const meter = new Meter();
        try {
          const journal = await advance(run, input, meter);
          if (run.secrets.throne && input.stage === 'debate') {
            journal.usage.elapsedMs = Date.now() - receivedAt;
            journal.usage.search = meter.search;
            run.secrets.throne.usd += meter.total;
            measured = { search: meter.search, usd: meter.total, runUsd: run.secrets.throne.usd };
          }
          return { response: turn.response.parse(journal.response), journal };
        } finally {
          // Spend made is spend counted, even if the turn then fails.
          await record(meter.total);
        }
      },
      input.seq,
      throne,
    );
    if (measured)
      console.info('P23', {
        turn: input.seq,
        elapsedMs: Date.now() - receivedAt,
        ...measured,
      });
    return result;
  });
}
export const postTurn = turnRoute();

export const postInspect = route(look.request, async (user, input) => {
  if (input.preview) {
    // A read-only offer also restores the hand after a lost response or reload.
    const run = await loadRun(user, input.runId);
    const offer = await inspect(run, input);
    return json(look.response.parse({ ...offer, held: run.cards_held }));
  }
  return change(user, input.runId, async (run) => ({
    response: look.response.parse(await inspect(run, input)),
  }));
});

export const postCounter = route(attack.request, (user, input, receivedAt) =>
  change(user, input.runId, async (run) => ({
    response: attack.response.parse(counter(run, input, receivedAt)),
  })),
);
