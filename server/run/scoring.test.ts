import { it, expect } from 'vitest';
import { content } from '../content/index.js';
import type { Verdict } from '../ai/contracts.js';
import { scoreTurn } from './scoring.js';
const cfg = content.config.scoring;
const start = {
  ego: cfg.start,
  called: [] as string[],
  active: ['R2', 'R4', 'R5'],
  core: ['C1', 'C2', 'C3'],
};
const blank: Verdict = {
  evidence: 0,
  rebuttal: 0,
  logic: 0,
  stance: 'opposed',
  fact_error: false,
  callout_bias_id: null,
  callout_reason: '',
  best_quote: '',
};
const flawless = (id: string | null = null): Verdict => ({
  ...blank,
  evidence: 3,
  rebuttal: 3,
  logic: 3,
  callout_bias_id: id,
  callout_reason: id ? 'specific contradiction' : '',
});

it('adds core 10 and rotating 25 once each, only with a reason', () => {
  let state = start;
  for (const [id, bonus] of [
    ['C1', 10],
    ['C1', 0],
    ['R4', 25],
    ['R4', 0],
  ] as const) {
    const step = scoreTurn(state, flawless(id), false, cfg);
    expect(step.base).toBe(9);
    expect(step.bonus).toBe(bonus);
    state = { ...state, ...step };
  }
  expect(state.called).toEqual(['C1', 'R4']);
  expect(scoreTurn(start, { ...flawless('R2'), callout_reason: '' }, false, cfg).bonus).toBe(0);
});
it('heals errors by 5, misses by 3 and rejects inactive callouts', () => {
  const state = { ...start, ego: 40 };
  expect(scoreTurn(state, { ...blank, fact_error: true }, false, cfg)).toMatchObject({
    ego: 45,
    reactions: ['smirk'],
  });
  for (const stance of ['empty', 'off_topic', 'agree'] as const) {
    expect(scoreTurn(state, { ...flawless('R2'), stance }, true, cfg)).toMatchObject({
      ego: 43,
      called: [],
    });
  }
  expect(scoreTurn(state, { ...blank, callout_bias_id: 'R9' }, false, cfg)).toMatchObject({
    ego: 43,
    reactions: ['projecting'],
    called: [],
  });
});
it('preserves half points and raises only relevant evidence to two', () => {
  expect(scoreTurn(start, { ...blank, logic: 1 }, false, cfg).ego).toBe(99.5);
  expect(scoreTurn(start, blank, true, cfg).base).toBe(3);
  expect(scoreTurn(start, flawless(), true, cfg).base).toBe(9);
});
it('ten flawless turns with all three core callouts stop at 15 and lose', () => {
  let state = start;
  for (let turn = 0; turn < 10; turn++) {
    const step = scoreTurn(state, flawless(start.core[turn]), false, cfg);
    expect(step.won).toBe(false);
    expect(step.ego).toBeGreaterThanOrEqual(15);
    if (turn === 9) {
      expect(step.ego).toBe(15);
      expect(step.reactions).toContain('gloat');
    }
    state = { ...state, ...step };
  }
  expect(scoreTurn(state, flawless('R4'), false, cfg)).toMatchObject({ ego: 0, won: true });
});
it('one rotating callout unlocks the floor permanently, winning exactly at zero', () => {
  const first = scoreTurn(start, flawless('R2'), false, cfg);
  expect(first.ego).toBe(66);
  const state = { ...start, called: first.called, ego: 9.5 };
  const near = scoreTurn(state, flawless(), false, cfg);
  expect(near).toMatchObject({ ego: 0.5, won: false });
  expect(scoreTurn({ ...state, ego: near.ego }, { ...blank, logic: 1 }, false, cfg)).toMatchObject({
    ego: 0,
    won: true,
  });
});

it('uses configured thresholds, weights, bonuses and floor without exposing exact ego', () => {
  const tuned = { ...cfg, logic: 1, core: 7, floor: 18 };
  expect(scoreTurn(start, { ...blank, logic: 1 }, false, tuned).base).toBe(1);
  const atFloor = scoreTurn({ ...start, ego: 20 }, flawless('C1'), false, tuned);
  expect(atFloor).toMatchObject({ ego: 18, bonus: 7, boss: { crackLevel: 3 } });
  expect(scoreTurn({ ...start, ego: 21 }, blank, false, tuned).boss).toEqual(atFloor.boss);
  for (const [i, ego] of cfg.cracks.entries()) {
    const state = { ...start, ego, called: ['R2'] };
    expect(scoreTurn(state, blank, false, cfg).boss.crackLevel).toBe(i + 1);
  }
});

it('opens the eyes at six damage, stays alert and goes wide on a valid callout', () => {
  const near = scoreTurn(start, { ...blank, evidence: 2, rebuttal: 2, logic: 1 }, false, cfg);
  expect(near.boss.eyes).toBe('closed');
  const heard = scoreTurn(start, { ...blank, evidence: 2, rebuttal: 2, logic: 2 }, false, cfg);
  expect(heard.boss.eyes).toBe('open');
  expect(heard.reactions).toContain('eyes');
  expect(scoreTurn({ ...start, ...heard }, blank, false, cfg).boss.eyes).toBe('open');
  const hit = scoreTurn(start, flawless('C1'), false, cfg);
  expect(hit.boss.eyes).toBe('wide');
  expect(hit.reactions).toContain('burst');
  expect(scoreTurn({ ...start, ...hit }, blank, false, cfg).boss.eyes).toBe('wide');
});
