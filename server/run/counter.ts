import { content } from '../content/index.js';
import { finish, RunError, type Choice, type Run } from './state.js';

function current({ mode, secrets }: Run) {
  const attack = content.counters[mode].find((c) => c.id === secrets.counters[secrets.attack]);
  if (!attack) throw new Error('Missing attack');
  return attack;
}
export function nextAttack(run: Run) {
  const { question, choices } = current(run);
  run.secrets.deadline = Date.now() + content.config.counter.seconds * 1000;
  return { attack: run.secrets.attack, question, choices };
}
export function counter(run: Run, { attack, choice }: Choice, receivedAt: number) {
  const s = run.secrets;
  if (run.stage !== 'counter' || s.attack !== attack) throw new RunError('wrong_attack');
  const correct = receivedAt <= s.deadline && choice === current(run).correct;
  if (!correct) s.hits++;
  s.attack++;
  const result = { correct, hits: s.hits };
  if (s.hits >= content.config.counter.hits)
    return { ...result, outcome: finish(run, 'thrown_out') };
  if (s.attack === s.counters.length) return { ...result, outcome: finish(run, 'win') };
  return { ...result, next: nextAttack(run) };
}
