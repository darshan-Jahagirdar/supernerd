import { POST as start } from '../api/run/start.js';
import { POST as turn } from '../api/run/turn.js';
import { startThrone, turnThrone } from '../server/run/throne.js';
import { content } from '../server/content/index.js';
import { availableTopics } from '../server/run/selection.js';
import type { Journal, Run } from '../server/run/state.js';
import { args, usd, writeJson } from './eval-lib.js';

// npm run debate:live -- [--max-usd 1] [--skip-gates] or NODE_ENV=development npm run debate:live -- --throne --max-usd 0.20
// A scripted Easy run through the real API handlers (start, then turn) with the
// real judge, persona and library retrieval. Only the run's own storage is held in
// memory: auth, caps, leases, saves and spend records are answered here, so the
// shared database gets no test runs, turns or spend rows. Library reads (aliases,
// chunks, match_chunks) and Gemini go out for real. Spend is capped by --max-usd.

const opts = args();
const throne = opts.flag('throne');
const timings: { turn: number; elapsedMs: number; usd: number }[] = [];
if (process.env.AI_PROVIDER === 'mock') throw new Error('debate:live needs the real AI');
const supabase = new URL(process.env.VITE_SUPABASE_URL ?? 'https://missing.invalid').host;
const user = crypto.randomUUID();
const realFetch = globalThis.fetch;
let run = {} as Run;
// The handlers change the run through the stubs; read its stage fresh each time.
const stage = () => run.stage as string;
let lease: string | null = null;
let spent = 0;
const journals: Journal[] = [];

globalThis.fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
  const target = new URL(url instanceof Request ? url.url : String(url));
  if (target.host !== supabase) return realFetch(url, init);
  const path = target.pathname.replace('/rest/v1/', '');
  const body = JSON.parse(String(init?.body ?? '{}'));
  const reply = (value: unknown) => Response.json(value);
  switch (path) {
    case '/auth/v1/user':
      return reply({ id: user, app_metadata: { provider: 'google' } });
    case 'rpc/sn_api_call':
      return reply({ handle: 'Scripted', badges: [], runs: 0, library: 0 });
    case 'rpc/sn_spend':
      return reply(true);
    case 'rpc/sn_record_spend':
      spent += Number(body.p_usd);
      return reply(spent);
    case 'rpc/sn_start_run':
      run = body.p_run;
      return reply(2);
    case 'rpc/sn_claim_turn':
      if (lease) return reply(false);
      lease = body.p_token;
      return reply(true);
    case 'rpc/sn_save_run':
      if (body.p_token !== lease) return reply(false);
      run = body.p_run;
      if (body.p_turn) {
        journals.push(body.p_turn);
        run.seq++;
      }
      return reply(true);
    case 'runs':
      if (init?.method === 'PATCH') {
        lease = null;
        return new Response(null, { status: 204 });
      }
      return reply(target.searchParams.has('id') ? run : []);
    case 'turns':
      return reply([]);
    default:
      return realFetch(url, init);
  }
};

async function post(handler: typeof start, body: unknown) {
  const response = await handler(
    new Request('https://local.test/api/run', {
      method: 'POST',
      headers: { authorization: 'Bearer scripted', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
  const result = await response.json();
  if (response.status !== 200) throw new Error(`HTTP ${response.status}: ${JSON.stringify(result)}`);
  return result;
}

// The player's callouts, one per bias, in the player's own words (Easy facts).
const callouts: Record<string, string> = {
  C1: 'And you condemn Rogers for refusing the Accords but excuse Stark, who built Ultron in secret in Age of Ultron. You excuse in Stark what you condemn in Rogers.',
  C2: "And you won't even look at the sealed glass behind you. You change the subject every time worthiness comes up.",
  C3: 'You sneer at humble heroes, yet Loki only became one in Loki season 2, when he gave up his glorious purpose to hold the timelines together.',
  R1: 'You keep Doom\'s mask polished like a shrine. In Avengers: Doomsday he destroys a world to rule one rebuilt world alone, the way you hoard every comic.',
  R2: "You back Thanos killing Gamora for a stone because results matter, but you'd never accept that logic if a pilgrim took your throne to free the comics.",
  R3: 'You sneer at successors, but Steve gave Sam the shield at the end of Endgame, and you replaced the Sage on that throne yourself.',
  R4: 'You rank heroes by power level, but only Steve Rogers moved Thor\'s hammer at the Age of Ultron party, and in Endgame he wields it against Thanos.',
  R5: "You call Thanos and Killmonger the only honest ones, yet Thanos threw his own daughter off a cliff on Vormir. It's not honesty you admire, it's the villain.",
  R6: 'You call Peter Parker a child playing hero, but Stark recruited that schoolboy himself, and you were a kid who loved comics before you took that throne.',
  R7: 'You quote the playboy and skip everything after: Stark changed, raised a daughter and gave his life with the Gauntlet in Endgame.',
  R8: "You threw the Fantastic Four's badge in a corner because you think family is weakness, but Stark's family is the reason he went back.",
};

const easy = availableTopics(content, 'easy');
const lines: { turn: number; stage: string; player: string; speaker: string; text: string; words: number; citations: string[]; cost: number }[] = [];
const say = (s: string) => { if (!throne) console.log(s); };

async function step(text: string, cardIds?: string[]) {
  if (spent >= opts.maxUsd) throw new Error(`Stopped at --max-usd ${opts.maxUsd}`);
  // Leave room for the last judge and persona, including their retries.
  if (throne && opts.maxUsd - spent < 0.05) throw new Error('Stopped before spend cap');
  const started = performance.now();
  const before = journals.length;
  const send = throne ? turnThrone : turn;
  const body = { runId: run.id, seq: run.seq, stage: run.stage, input: { text, via: 'typed' }, cardIds };
  // A 503 leaves the run unchanged, so the same seq can be sent again once.
  const result = await post(send, body).catch(async (error: Error) => {
    if (!error.message.startsWith('HTTP 503')) throw error;
    say(`  (503, retrying the same seq once)`);
    return post(send, body);
  });
  const journal = journals[before];
  const cost = journal?.cost_usd ?? 0;
  if (journal.stage === 'debate') timings.push({
    turn: timings.length + 1, elapsedMs: Math.round(performance.now() - started), usd: cost,
  });
  say(`\n[${journal?.stage}] player: ${text || '(enter)'}`);
  for (const l of result.lines) {
    const words = l.text.split(/\s+/).filter(Boolean).length;
    say(`  ${l.speaker}: ${l.text}  (${words} words)`);
    lines.push({ turn: before, stage: journal?.stage ?? '', player: text, speaker: l.speaker, text: l.text, words, citations: result.citations.map((c: { label: string }) => c.label), cost });
  }
  if (result.citations.length) say(`  cited: ${result.citations.map((c: { label: string }) => c.label).join('; ')}`);
  if (result.reactions.length) say(`  reactions: ${result.reactions.join(', ')}`);
  say(`  cost ${usd(cost)} · stage → ${result.stage}`);
  return result;
}

const first = await post(throne ? startThrone : start, { mode: 'easy' });
say(`run ${first.runId.slice(0, 8)} · ${first.lines.map((l: { text: string }) => l.text).join(' / ')}`);
if (!throne && opts.flag('skip-gates')) run.stage = 'hall';
else if (!throne) {
  await step('Claim 3 is false. Stark never wields that hammer against Thanos: in Endgame it is Steve Rogers who lifts it and fights Thanos with it.');
  if (stage() === 'tersa')
    await step('Steve Rogers. A soldier frozen in the ice for seventy years wakes up a man out of time, and the shield is how the world still knows him.');
  if (stage() === 'candela')
    await step("Yes, mercy is a strength. In Civil War Black Panther spares Zemo at the end instead of killing him for his father's death, and that ends the cycle of revenge.");
  if (stage() === 'candela')
    await step('Even then. T\'Challa could have killed Zemo and chose not to; Zemo lives to face justice, and T\'Challa stops being a weapon of revenge. Mercy took more strength than the kill.');
  if (stage() !== 'hall') {
    say(`\nThrown out at a gate (${run.stage}); continuing the debate from the hall for the check.`);
    run.stage = 'hall';
    run.result = null;
  }
}
await step('');
const called = new Set<string>();
while (stage() === 'debate') {
  const topic = easy.find((t) => t.id === run.secrets.topics[Math.floor(run.secrets.turn / 2)]);
  if (!topic) throw new Error('Unknown topic');
  const followUp = run.secrets.turn % 2 === 1;
  let text = followUp ? topic.strong.slice(2, 4).join(' ') : topic.strong.slice(0, 2).join(' ');
  if (followUp) {
    const target = [run.secrets.hint, ...topic.biases].find(
      (b) => topic.biases.includes(b) && !called.has(b) && callouts[b],
    );
    if (target) {
      called.add(target);
      text = `${topic.strong[2]} ${callouts[target]}`;
    }
  }
  const card = throne && !followUp && content.souvenirs.find(
    (s) => run.cards_held.includes(s.id) && !s.sealed && s.topics.includes(topic.id),
  );
  await step(text.slice(0, 600), card ? [card.id] : undefined);
}

const boss = lines.filter((l) => l.speaker === 'boss' && l.stage === 'debate');
const debateTurns = journals.filter((j) => j.stage === 'debate');
const gateTurns = journals.filter((j) => ['lauda', 'tersa', 'candela'].includes(j.stage));
const avg = (js: Journal[]) => (js.length ? js.reduce((n, j) => n + j.cost_usd, 0) / js.length : 0);
const summary = {
  outcome: run.stage,
  turns: journals.length,
  debateTurns: debateTurns.length,
  bossLines: boss.length,
  over45: boss.filter((l) => l.words > 45).length,
  bossWithCitations: new Set(boss.filter((l) => l.citations.length).map((l) => l.turn)).size,
  costPerDebateTurn: avg(debateTurns),
  costPerGateTurn: avg(gateTurns),
  inputTokens: journals.reduce((n, j) => n + j.usage.inputTokens, 0),
  outputTokens: journals.reduce((n, j) => n + j.usage.outputTokens, 0),
  totalUsd: spent,
};
console.log(JSON.stringify(summary, null, 2));
if (throne) writeJson('evals/debate/throne.json', { summary, timings });
else writeJson('evals/debate/last-run.json', { summary, lines });
