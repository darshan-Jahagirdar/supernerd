import { modes, type Mode, type Topic } from '../shared/content-schema.js';
import type { DebateInput, Verdict } from '../server/ai/contracts.js';
import { Meter, createGemini } from '../server/ai/gemini.js';
import { GeminiJudge } from '../server/ai/real.js';
import { content } from '../server/content/index.js';
import { retrieve } from '../server/library/retrieve.js';
import { args, pct, readJsonl, runCapped, usd, writeJson } from './eval-lib.js';

// npm run eval:judge -- [--max-usd 1] [--only g01,g02] [--no-retrieval]
// Runs the real judge on P18's golden set (evals/judge/golden.jsonl) and scores
// it against the expected bands. The P17b bar: ≥ 85% within band.

type Golden = {
  id: string;
  mode: Mode;
  category: string;
  topic: string;
  stance: string;
  active: string[];
  lastClaim?: string;
  answer: string;
  expected: {
    band: ('zero' | 'low' | 'mid' | 'high')[];
    stance: Verdict['stance'];
    fact_error: boolean;
    callout: { bias: string | null; result: string };
  };
};

const { scoring } = content.config;
function band(v: Verdict) {
  if (v.stance !== 'opposed') return 'zero';
  const base = v.evidence * scoring.evidence + v.rebuttal * scoring.rebuttal + v.logic * scoring.logic;
  return base <= 3 ? 'low' : base <= 5.5 ? 'mid' : 'high';
}

function topic(g: Golden): Topic {
  return {
    id: 'golden',
    question: g.topic,
    stance: g.stance,
    rationale: '',
    bestCase: { boss: '', player: '' },
    evidence: {},
    biases: [],
    strong: [''],
    dumb: [''],
  };
}

const opts = args();
const rows = readJsonl<Golden>('evals/judge/golden.jsonl').filter(
  (g) => !opts.only || opts.only.includes(g.id),
);
const meter = new Meter();
const gemini = createGemini();
const all = [...content.biases.core, ...content.biases.rotating];
const started = Date.now();
let retrievalFailures = 0;

// The judge's every-mode verification set, as the engine builds it. Local DNS to
// Supabase can stall (progress.md, P17a), so one retry, then grade without it.
async function verifySet(text: string, mode: Mode, m: Meter) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return (await retrieve(text, mode, { gemini, meter: m })).judge;
    } catch {
      if (attempt) retrievalFailures++;
    }
  }
  return [];
}

const { results, stopped } = await runCapped(rows, meter, opts.maxUsd, opts.concurrency, async (g, m) => {
  const verify =
    opts.flag('no-retrieval') || !g.answer.trim() ? [] : await verifySet(g.answer, g.mode, m);
  const input: DebateInput = {
    mode: g.mode,
    topic: topic(g),
    lastClaim: g.lastClaim ?? '',
    text: g.answer,
    biases: all.filter((b) => b.modes.includes(g.mode)),
    acted: [],
    cards: [],
    snippets: [],
    verify,
  };
  const failed: Verdict = {
    evidence: 0,
    rebuttal: 0,
    logic: 0,
    fact_error: false,
    stance: 'empty',
    callout_bias_id: 'ERROR',
    callout_reason: '',
    best_quote: '',
  };
  // A judge failure counts as a miss on every measure, never as a skipped case.
  const verdict = await new GeminiJudge(m, gemini).debate(input).catch(() => failed);
  const got = band(verdict);
  const e = g.expected;
  const callout =
    e.callout.result === 'landed' || e.callout.result === 'projecting' ? e.callout.bias : null;
  return {
    id: g.id,
    mode: g.mode,
    category: g.category,
    band: got,
    expected: e.band,
    error: verdict === failed,
    inBand: verdict !== failed && e.band.includes(got),
    stance: verdict !== failed && verdict.stance === e.stance,
    fact: verdict !== failed && verdict.fact_error === e.fact_error,
    callout: verdict !== failed && verdict.callout_bias_id === callout,
    verdict,
    cost: m.total,
  };
});

const done = results.filter((r): r is NonNullable<typeof r> => Boolean(r));
const count = (f: (r: (typeof done)[number]) => boolean) => done.filter(f).length;
for (const r of done) {
  const misses = [
    !r.inBand && `band ${r.band}≠${r.expected.join('/')}`,
    !r.stance && `stance ${r.verdict.stance}`,
    !r.fact && `fact_error ${r.verdict.fact_error}`,
    !r.callout && `callout ${r.verdict.callout_bias_id}`,
  ].filter(Boolean);
  const v = r.verdict;
  console.log(
    `${r.inBand ? '✓' : '✗'} ${r.id} ${r.mode.padEnd(6)} ${r.category.padEnd(19)} e${v.evidence} r${v.rebuttal} l${v.logic} ${misses.join(', ')}`,
  );
}
const summary = {
  model: content.config.tiers.judge.model,
  retrieval: !opts.flag('no-retrieval'),
  retrievalFailures,
  judgeErrors: done.filter((r) => r.error).length,
  cases: done.length,
  of: rows.length,
  stoppedAtCap: stopped,
  withinBand: count((r) => r.inBand),
  stance: count((r) => r.stance),
  factError: count((r) => r.fact),
  callout: count((r) => r.callout),
  allFour: count((r) => r.inBand && r.stance && r.fact && r.callout),
  byMode: Object.fromEntries(
    modes.map((m) => [m, `${count((r) => r.mode === m && r.inBand)}/${count((r) => r.mode === m)}`]),
  ),
  spendUsd: meter.total,
  judgeCalls: meter.calls.filter((c) => c.tier === 'judge').length,
  seconds: Math.round((Date.now() - started) / 1000),
};
const n = done.length;
console.log(
  `\nwithin band ${summary.withinBand}/${n} (${pct(summary.withinBand, n)}) · stance ${pct(summary.stance, n)} · fact_error ${pct(summary.factError, n)} · callout ${pct(summary.callout, n)} · all four ${pct(summary.allFour, n)}`,
);
console.log(
  `by mode ${JSON.stringify(summary.byMode)} · spend ${usd(meter.total)} (${summary.judgeCalls} judge calls) · ${summary.seconds}s${stopped ? ' · STOPPED AT --max-usd' : ''}`,
);
if (!opts.only) writeJson('evals/judge/last-run.json', { summary, results: done });
if (!opts.only && (stopped || summary.withinBand / Math.max(1, rows.length) < 0.85))
  process.exitCode = 1;
