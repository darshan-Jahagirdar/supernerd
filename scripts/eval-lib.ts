import { readFileSync, writeFileSync } from 'node:fs';
import { Meter } from '../server/ai/gemini.js';

// Shared helpers for the eval scripts. They call the real models, so every run
// has a spend cap: --max-usd (default 1). No new case starts once the meter passes it.

export function args() {
  const argv = process.argv.slice(2);
  const value = (name: string) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const maxUsd = Number(value('max-usd') ?? 1);
  if (!(maxUsd > 0)) throw new Error('--max-usd must be positive');
  return {
    maxUsd,
    only: value('only')?.split(','),
    concurrency: Number(value('concurrency') ?? 4),
    flag: (name: string) => argv.includes(`--${name}`),
  };
}

export function readJsonl<T>(path: string): T[] {
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as T);
}

export function writeJson(path: string, value: unknown) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

// Runs work over items, a few at a time, until done or the spend cap is reached.
export async function runCapped<T, R>(
  items: T[],
  meter: Meter,
  maxUsd: number,
  concurrency: number,
  work: (item: T, meter: Meter) => Promise<R>,
) {
  const results: (R | undefined)[] = new Array(items.length);
  let next = 0;
  let stopped = false;
  async function worker() {
    while (next < items.length) {
      if (meter.total >= maxUsd) {
        stopped = true;
        return;
      }
      const i = next++;
      const own = new Meter();
      try {
        // A network failure (this Mac's DNS stalls, P17a) gets one more try;
        // after that the case is left out and the run fails on the count.
        results[i] = await work(items[i], own).catch((error: Error) => {
          console.error(`retrying case ${i + 1}: ${error.message}`);
          return work(items[i], own);
        });
      } catch (error) {
        console.error(`case ${i + 1} failed: ${(error as Error).message}`);
      } finally {
        for (const c of own.calls) meter.add(c);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  return { results, stopped };
}

export function usd(n: number) {
  return `$${n.toFixed(5)}`;
}
export function pct(n: number, d: number) {
  return d ? `${((100 * n) / d).toFixed(1)}%` : 'n/a';
}
