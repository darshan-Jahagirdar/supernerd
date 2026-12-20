import { afterEach, expect, it, vi } from 'vitest';
import { callLimit, releaseTurn } from '../db/accounts.js';
import { checkSpend, consume, takeApiSlot, withTurn } from './index.js';

vi.mock('../db/accounts.js', () => ({ callLimit: vi.fn(), releaseTurn: vi.fn() }));
const rpc = vi.mocked(callLimit);
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

it('returns remaining allowances clamped to zero and refuses a full rolling minute', async () => {
  const profile = { handle: null, badges: [] };
  rpc
    .mockResolvedValueOnce({ ...profile, runs: 1, library: 3 })
    .mockResolvedValueOnce({ ...profile, runs: 4, library: 10 })
    .mockResolvedValueOnce(null);
  expect(await takeApiSlot('a')).toEqual({ ...profile, runsLeft: 2, libraryLeft: 7 });
  expect(await takeApiSlot('a')).toMatchObject({ runsLeft: 0, libraryLeft: 0 });
  expect(await takeApiSlot('a')).toBeNull();
  expect(rpc).toHaveBeenCalledWith('sn_api_call', { p_user: 'a', p_max: 20 });
});

it('uses daily caps for runs/questions and binds each voice cap to a run', async () => {
  rpc.mockResolvedValueOnce(true).mockResolvedValue(false);
  expect(await consume('a', { kind: 'runs' })).toBe(true);
  expect(await consume('a', { kind: 'library' })).toBe(false);
  await consume('a', { kind: 'stt', runId: 'r' });
  await consume('a', { kind: 'tts', runId: 'r' });
  expect(rpc.mock.calls).toEqual([
    ['sn_consume', { p_user: 'a', p_max: 3, p_kind: 'runs', p_run: null }],
    ['sn_consume', { p_user: 'a', p_max: 10, p_kind: 'library', p_run: null }],
    ['sn_consume', { p_user: 'a', p_max: 15, p_kind: 'stt', p_run: 'r' }],
    ['sn_consume', { p_user: 'a', p_max: 30, p_kind: 'tts', p_run: 'r' }],
  ]);
});

it('only releases its own claim on failure and never runs a refused turn', async () => {
  rpc.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  const work = vi.fn().mockRejectedValue(new Error('failed turn'));
  await expect(withTurn('a', 'r', work)).rejects.toThrow('failed turn');
  expect(await withTurn('a', 'r', work)).toEqual({ acquired: false });
  expect(work).toHaveBeenCalledTimes(1);
  expect(releaseTurn).toHaveBeenCalledTimes(1);
  expect(releaseTurn).toHaveBeenCalledWith('a', 'r', rpc.mock.calls[0][1].p_token);
});

it('checks spend without charging, respects denial and fails closed on invalid inputs', async () => {
  for (const value of [undefined, '0', '-1', 'NaN', 'Infinity']) {
    vi.stubEnv('DAILY_BUDGET_USD', value);
    expect(await checkSpend()).toBe(false);
  }
  vi.stubEnv('DAILY_BUDGET_USD', '1.25');
  expect(await checkSpend(-1)).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockResolvedValueOnce('true');
  expect(await checkSpend()).toBe(true);
  expect(rpc).toHaveBeenCalledWith('sn_spend', { p_budget: 1.25, p_usd: 0 });
  expect(await checkSpend(0.1)).toBe(false);
  await expect(checkSpend()).rejects.toThrow();
});
