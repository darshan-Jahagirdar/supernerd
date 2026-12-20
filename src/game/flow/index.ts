const next = {
  TITLE: ['BRIDGE'],
  BRIDGE: ['GATE_LAUDA'],
  GATE_LAUDA: ['GATE_TERSA', 'THROWN_OUT'],
  GATE_TERSA: ['GATE_CANDELA', 'THROWN_OUT'],
  GATE_CANDELA: ['HALL', 'THROWN_OUT'],
  HALL: ['THRONE_INTRO'],
  THRONE_INTRO: ['DEBATE'],
  DEBATE: ['DEBATE', 'COUNTER', 'THROWN_OUT'],
  COUNTER: ['COUNTER', 'FINALE', 'THROWN_OUT'],
  FINALE: ['WIN', 'THROWN_OUT'],
  WIN: ['ON_THRONE'],
  ON_THRONE: ['BOSS_RETURN', 'BRIDGE'],
  BOSS_RETURN: ['BRIDGE', 'ON_THRONE'],
  THROWN_OUT: ['TITLE'],
} as const;

type Stage = keyof typeof next;
export type State =
  | { stage: Exclude<Stage, 'DEBATE' | 'COUNTER'> }
  | { stage: 'DEBATE'; q: number; t: number }
  | { stage: 'COUNTER'; k: number };

export function desktopRequired(width: number, finePointer: boolean) {
  return width < 1024 || !finePointer;
}

// The desktop gate suspends a run. Resizing must never restart it or skip a stage.
export class Flow {
  private current?: State;
  gated = false;

  get stage() {
    return this.gated ? 'DESKTOP_GATE' : (this.current?.stage ?? 'BOOT');
  }

  get state() {
    return this.current;
  }

  boot(won: boolean) {
    if (this.current) throw new Error('Already booted');
    this.current = { stage: won ? 'ON_THRONE' : 'TITLE' };
  }

  // Only apply a returned state. No verdicts or counter increments on the client.
  accept(response: State) {
    if (!this.current || !(next[this.current.stage] as readonly Stage[]).includes(response.stage)) {
      throw new Error(`Unexpected transition from ${this.stage} to ${response.stage}`);
    }
    this.current = response;
  }
}
