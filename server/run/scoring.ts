import type { BossState } from '../../shared/api.js';
import type { Reaction, Scoring } from '../../shared/content-schema.js';
import type { Verdict } from '../ai/contracts.js';

export type ScoreState = {
  ego: number;
  listening?: boolean;
  called: string[];
  active: string[];
  core: string[];
};
export function bossState(
  ego: number,
  config: Scoring,
  listening = false,
  called = false,
): BossState {
  const crackLevel = config.cracks.filter((limit) => ego <= limit).length;
  return {
    eyes: called || crackLevel >= 3 ? 'wide' : listening ? 'open' : 'closed',
    crackLevel,
    // Derive the visual from the public tier so it cannot reveal the exact score.
    halo: ego === 0 ? 0 : 1 - crackLevel / (config.cracks.length + 1),
  };
}

export function scoreTurn(state: ScoreState, verdict: Verdict, relevant: boolean, config: Scoring) {
  const { active, core } = state;
  const called = [...state.called];
  const reactions: Reaction[] = [];
  const id = verdict.callout_bias_id;
  const miss = verdict.stance !== 'opposed';
  const evidence = Math.max(verdict.evidence, relevant ? config.cardEvidence : 0);
  const base = miss
    ? 0
    : evidence * config.evidence +
      verdict.rebuttal * config.rebuttal +
      verdict.logic * config.logic;
  let heal = verdict.fact_error ? config.factHeal : miss ? config.missHeal : 0;
  let bonus = 0;
  if (verdict.fact_error || (miss && verdict.stance !== 'agree') || (!miss && !id && !evidence))
    reactions.push('smirk');
  if (verdict.stance === 'agree') reactions.push('sheep');
  if (!miss && id && !called.includes(id)) {
    if (!active.includes(id) && !core.includes(id)) {
      reactions.push('projecting');
      heal += config.missHeal;
    } else if (verdict.callout_reason.trim()) {
      bonus = active.includes(id) ? config.rotating : config.core;
      called.push(id);
      reactions.push('burst');
    }
  }
  const floor = called.some((b) => active.includes(b)) ? 0 : config.floor;
  const raw = state.ego - base - bonus + heal;
  const ego = Math.max(floor, raw);
  if (floor && raw <= floor) reactions.unshift('gloat');
  const listening = state.listening || state.ego - ego >= 6;
  const boss = bossState(ego, config, listening, called.length > 0);
  const prior = bossState(state.ego, config, state.listening, state.called.length > 0);
  if (boss.eyes !== prior.eyes) reactions.push('eyes');
  return { ego, called, listening, base, bonus, heal, reactions, boss, won: ego === 0 };
}
