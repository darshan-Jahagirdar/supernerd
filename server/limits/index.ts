import { z } from 'zod';
import config from '../../content/config.json' with { type: 'json' };
import { meResponse, type Me } from '../../shared/api.js';
import { callLimit, releaseTurn } from '../db/accounts.js';

const { caps } = config;
const snapshot = meResponse.pick({ handle: true, badges: true }).extend({
  runs: z.int().nonnegative(),
  library: z.int().nonnegative(),
});

// All authenticated handlers take one slot before parsing player input.
export async function takeApiSlot(userId: string): Promise<Me | null> {
  const result = await callLimit('sn_api_call', { p_user: userId, p_max: caps.callsPerMinute });
  if (result === null) return null;
  const { runs, library, ...profile } = snapshot.parse(result);
  return meResponse.parse({
    ...profile,
    runsLeft: Math.max(0, caps.runs - runs),
    libraryLeft: Math.max(0, caps.library - library),
  });
}

type Usage = { kind: 'runs' | 'library' } | { kind: 'tts' | 'stt'; runId: string };

export async function consume(userId: string, usage: Usage) {
  return z.boolean().parse(
    await callLimit('sn_consume', {
      p_user: userId,
      p_kind: usage.kind,
      p_max: caps[usage.kind],
      p_run: 'runId' in usage ? usage.runId : null,
    }),
  );
}

export async function withTurn<T>(
  userId: string,
  runId: string,
  work: (token: string) => Promise<T>,
) {
  const token = crypto.randomUUID();
  const claimed = await callLimit('sn_claim_turn', {
    p_user: userId,
    p_run: runId,
    p_token: token,
  });
  if (!z.boolean().parse(claimed)) return { acquired: false } as const;
  try {
    return { acquired: true, value: await work(token) } as const;
  } finally {
    await releaseTurn(userId, runId, token);
  }
}

function dailyBudget() {
  const budget = Number(process.env.DAILY_BUDGET_USD);
  return Number.isFinite(budget) && budget > 0 ? budget : null;
}

// The kill switch (A7.4). With no argument, only check it: true while today's
// spend is under DAILY_BUDGET_USD. Pass a cost to charge it only if it fits.
export async function checkSpend(usd = 0) {
  const budget = dailyBudget();
  if (budget === null || !Number.isFinite(usd) || usd < 0) return false;
  return z.boolean().parse(await callLimit('sn_spend', { p_budget: budget, p_usd: usd }));
}

// Record what model calls actually cost (from server/ai Meter). Spend already made
// is always counted, even past the budget, so the next checkSpend() trips.
// Returns whether the switch is still open after this charge.
export async function recordSpend(usd: number) {
  if (!Number.isFinite(usd) || usd < 0) throw new Error('Invalid spend');
  const budget = dailyBudget();
  if (usd === 0) return budget !== null && (await checkSpend());
  const total = z.coerce.number().parse(await callLimit('sn_record_spend', { p_usd: usd }));
  return budget !== null && total < budget;
}
