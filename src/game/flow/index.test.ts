import { expect, it } from 'vitest';
import { desktopRequired, Flow, type State } from './index';

const run: State[] = [
  { stage: 'BRIDGE' },
  { stage: 'GATE_LAUDA' },
  { stage: 'GATE_TERSA' },
  { stage: 'GATE_CANDELA' },
  { stage: 'HALL' },
  { stage: 'THRONE_INTRO' },
  { stage: 'DEBATE', q: 1, t: 1 },
  { stage: 'DEBATE', q: 1, t: 2 },
  { stage: 'COUNTER', k: 1 },
  { stage: 'COUNTER', k: 2 },
  { stage: 'FINALE' },
  { stage: 'WIN' },
  { stage: 'ON_THRONE' },
];

it('gates boot and resize without losing the run', () => {
  const flow = new Flow();
  expect(flow.stage).toBe('BOOT');
  flow.gated = desktopRequired(1023, true);
  expect(flow.stage).toBe('DESKTOP_GATE');
  flow.gated = desktopRequired(1024, true);
  flow.boot(false);
  expect(flow.stage).toBe('TITLE');
  flow.accept(run[0]);
  flow.gated = desktopRequired(1500, false);
  expect(flow.stage).toBe('DESKTOP_GATE');
  flow.gated = false;
  expect(flow.stage).toBe('BRIDGE');
});

it('accepts the full run, including repeated judged turns, and can replay', () => {
  const flow = new Flow();
  flow.boot(false);
  for (const state of run) {
    flow.accept(state);
    expect(flow.state).toEqual(state);
  }
  flow.accept({ stage: 'BRIDGE' });
});

it('accepts expulsion from every judged stage and rejects skips', () => {
  for (const stage of ['GATE_LAUDA', 'GATE_TERSA', 'GATE_CANDELA', 'DEBATE', 'COUNTER', 'FINALE']) {
    const flow = new Flow();
    flow.boot(false);
    expect(() => flow.accept({ stage: 'WIN' })).toThrow();
    for (const state of run) {
      flow.accept(state);
      if (state.stage === stage) break;
    }
    flow.accept({ stage: 'THROWN_OUT' });
    expect(() => flow.accept({ stage: 'ON_THRONE' })).toThrow();
    flow.accept({ stage: 'TITLE' });
  }
});

it('returns winners to the throne and supports both boss event responses', () => {
  const flow = new Flow();
  flow.boot(true);
  expect(flow.stage).toBe('ON_THRONE');
  flow.accept({ stage: 'BOSS_RETURN' });
  flow.accept({ stage: 'ON_THRONE' });
  flow.accept({ stage: 'BOSS_RETURN' });
  flow.accept({ stage: 'BRIDGE' });
});
