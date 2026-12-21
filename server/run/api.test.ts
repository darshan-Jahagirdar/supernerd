import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POST as start } from '../../api/run/start.js';
import { POST as turn } from '../../api/run/turn.js';
import { POST as inspect } from '../../api/run/inspect.js';
import { POST as counter } from '../../api/run/counter.js';
import { content } from '../content/index.js';
import { Meter } from '../ai/gemini.js';
import { POST as startThrone } from '../../api/throne/start.js';
import { POST as turnThrone } from '../../api/throne/turn.js';
import { LibraryRetriever } from '../ai/index.js';
import { GeminiJudge, GeminiPersona } from '../ai/real.js';
import { MockJudge, MockPersona } from '../ai/mock.js';
import type { Journal, Run } from './state.js';

const user = crypto.randomUUID();
let run: Run;
let history: Journal[];
let budget: boolean;
let capped: boolean;
let lease: string | null;
let recorded: number[];

// Replace only Supabase HTTP. Auth, limits, service queries, Zod, mocks and
// all four Vercel entry points run together. SQL invariants also run in run_engine.sql.
async function upstream(url: RequestInfo | URL, options?: RequestInit) {
  const { pathname, searchParams: q } = new URL(String(url));
  const body = JSON.parse(String(options?.body ?? '{}'));
  const reply = (value: unknown) => Response.json(value);
  switch (pathname.replace('/rest/v1/', '')) {
    case '/auth/v1/user':
      return reply({ id: user, app_metadata: { provider: 'google' } });
    case 'rpc/sn_api_call':
      return reply({ handle: 'Player', badges: [], runs: 0, library: 0 });
    case 'rpc/sn_spend':
      return reply(budget);
    case 'rpc/sn_record_spend':
      recorded.push(body.p_usd);
      return reply(recorded.reduce((a, b) => a + b, 0));
    case 'rpc/sn_start_run':
      if (capped) return reply(null);
      run = body.p_run;
      return reply(2);
    case 'rpc/sn_claim_turn':
      if (lease || run.result || body.p_run !== run.id || body.p_user !== user) return reply(false);
      lease = body.p_token;
      return reply(true);
    case 'rpc/sn_save_run':
      if (body.p_token !== lease || body.p_user !== user || body.p_run.seq !== run.seq)
        return reply(false);
      run = body.p_run;
      if (body.p_turn) {
        history.push(body.p_turn);
        run.seq++;
      }
      return reply(true);
    case 'runs':
      expect(q.get('user_id')).toBe(`eq.${user}`);
      if (options?.method === 'PATCH') {
        expect(q.get('turn_token')).toBe(`eq.${lease}`);
        lease = null;
        return new Response(null, { status: 204 });
      }
      if (q.has('id')) return reply(run);
      expect(q.get('limit')).toBe('2');
      return reply([]);
    case 'turns': {
      expect(q.get('runs.user_id')).toBe(`eq.${user}`);
      if (q.get('run_id') !== `eq.${run.id}`) return reply([]);
      const journal = history[Number(q.get('seq')?.slice(3))];
      return reply(journal ? [{ response: journal.response }] : []);
    }
    case 'chunks': {
      const keys = q.get('key')?.slice(4, -1).split(',') ?? [];
      return reply(
        keys.map((key) => ({
          key,
          mode_min: 'easy',
          sources: { label: 'Database label', url: 'https://example.org/page' },
        })),
      );
    }
    default:
      throw new Error('Unexpected upstream');
  }
}
beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-anon');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service');
  vi.stubEnv('DAILY_BUDGET_USD', '1');
  vi.stubGlobal('fetch', upstream);
  history = [];
  recorded = [];
  budget = true;
  capped = false;
  lease = null;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function post(handler: typeof start, body: unknown, status = 200) {
  const request = new Request('https://example.org/api/run', {
    method: 'POST',
    headers: {
      authorization: 'Bearer test',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const response = await handler(request);
  const result = await response.json();
  expect(response.status, JSON.stringify(result)).toBe(status);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(JSON.stringify(result)).not.toMatch(
    /"(ego|secrets|correctAnswer|justification|active|fake|criteria|chunkKey)":/,
  );
  return result;
}
const input = (text: string, cardIds?: string[]) => ({
  runId: run.id,
  seq: run.seq,
  stage: run.stage,
  input: { text, via: 'typed' },
  cardIds,
});
const answer = (text: string, cardIds?: string[]) => post(turn, input(text, cardIds));
const look = (souvenirId: string, dropCardId?: string, status = 200) =>
  post(inspect, { runId: run.id, souvenirId, dropCardId }, status);
const pick = (choice: string, status = 200) =>
  post(counter, { runId: run.id, attack: run.secrets.attack, choice }, status);
function attack() {
  const current = content.counters[run.mode].find(
    (c) => c.id === run.secrets.counters[run.secrets.attack],
  );
  if (!current) throw new Error('Attack missing from fixture');
  return current;
}
async function hall() {
  const first = await post(start, { mode: 'easy' });
  expect(first).toMatchObject({ stage: 'lauda', runsLeft: 2, runId: run.id });
  expect((await answer('3')).stage).toBe('tersa');
  expect((await answer('Steve Rogers')).stage).toBe('candela');
  expect((await answer('Mercy takes courage')).stage).toBe('candela');
  const gate = await answer('It can end a feud');
  expect(gate.stage).toBe('hall');
  expect(gate.hint).toContain(
    content.biases.rotating.find((b) => b.id === run.secrets.hint)?.tells[0],
  );
}
function currentTopic() {
  const id = run.secrets.topics[Math.floor(run.secrets.turn / 2)];
  const topic = content.topics.easy.find((t) => t.id === id);
  if (!topic) throw new Error('Topic missing from fixture');
  return topic;
}
function argument(bias?: string) {
  const topic = currentTopic();
  const criterion = [...content.biases.core, ...content.biases.rotating].find((b) => b.id === bias)
    ?.criteria.easy;
  return [topic.strong[0], criterion].join(' ');
}
async function reachCounters() {
  await hall();
  let result = await answer('');
  expect(result.stage).toBe('debate');
  for (let i = 0; i < 10 && run.stage === 'debate'; i++) {
    const topic = currentTopic();
    const hint = run.secrets.hint;
    result = await answer(argument(topic.biases.includes(hint) ? hint : undefined));
  }
  expect(result.stage).toBe('counter');
  expect(run.ego).toBe(0);
  expect(run.secrets.called).toEqual([run.secrets.hint]);
  expect(result.next).toEqual({
    attack: 0,
    question: attack().question,
    choices: attack().choices,
  });
  return result;
}

it('wins through the API with one rotating callout, two hits and no premature answers', async () => {
  let result = await reachCounters();
  const count = run.secrets.counters.length;
  for (let i = 0; i < count; i++) {
    expect(Object.keys(result.next).sort()).toEqual(['attack', 'choices', 'question']);
    result = await pick(i < 2 ? 'timeout' : attack().correct);
    expect(result.correct).toBe(i >= 2);
  }
  expect(result).toEqual({ correct: true, hits: 2, outcome: 'win' });
  expect(run.result).toBe('win');
  await pick('A', 409);
});
it('throws out on the third hit including an expired correct choice and rejects repeated attacks', async () => {
  await reachCounters();
  expect((await pick('timeout')).hits).toBe(1);
  await post(counter, { runId: run.id, attack: 0, choice: 'A' }, 409);
  const wrong = attack().correct === 'A' ? 'B' : 'A';
  expect((await pick(wrong)).hits).toBe(2);
  vi.spyOn(Date, 'now').mockReturnValue(run.secrets.deadline + 1);
  expect(await pick(attack().correct)).toEqual({ correct: false, hits: 3, outcome: 'thrown_out' });
});
it('loses after all ten perfect core-only arguments at 15 and replays the terminal seq', async () => {
  await hall();
  await answer('enter');
  for (let i = 0; i < 9; i++) await answer(argument(content.biases.core[i]?.id));
  const last = input(argument());
  const response = await post(turn, last);
  expect(response).toMatchObject({
    stage: 'thrown_out',
    outcome: 'thrown_out',
    reactions: ['gloat'],
  });
  expect(run.ego).toBe(15);
  expect(run.secrets.turn).toBe(10);
  expect(run.secrets.called).toHaveLength(3);
  expect(await post(turn, last)).toEqual(response);
  expect(history).toHaveLength(15);
});
it('never drops a card for a blurb or sealed glass, including missing modes', async () => {
  await hall();
  await look('S1');
  for (const item of content.souvenirs) {
    if (!item.sealed && item.cards?.easy) continue;
    const result = await look(item.id);
    expect(result.card).toBeUndefined();
    expect(result.line.text).toBe(
      item.sealed ? content.lines.find((l) => l.id === item.line)?.text : item.blurb,
    );
    await look(item.id, 'S1', 409);
    expect(run.cards_held).toEqual(['S1']);
  }
  run.mode = 'hard';
  run.cards_held = [];
  expect((await look('S1')).card).toBeUndefined();
  expect(run.cards_held).toEqual([]);
});

it('restricts inspection, swaps four cards, consumes once and cites only supplied DB keys', async ({
  onTestFinished,
}) => {
  const key = content.souvenirs[0];
  if (key.sealed || !key.cards?.easy) throw new Error('Missing fixture');
  // Exercise a fifth offer without shipping a placeholder as evidence.
  content.souvenirs.push({ ...key, id: 'extra' });
  onTestFinished(() => {
    content.souvenirs.pop();
  });
  await hall();
  expect((await look('Mjolnir')).card).toBeUndefined();
  expect((await look('Stormbreaker')).line.speaker).toBe('candela');
  for (const id of ['S1', 'S1', 'S2', 'S3', 'S4']) expect((await look(id)).card.id).toBe(id);
  const offer = await post(inspect, { runId: run.id, souvenirId: 'extra', preview: true });
  expect(offer.card.citations[0].label).toBe('Database label');
  expect(offer.held).toEqual(['S1', 'S2', 'S3', 'S4']);
  expect(run.cards_held).toEqual(['S1', 'S2', 'S3', 'S4']);
  expect(await look('extra', undefined, 409)).toEqual({ error: 'hand_full' });
  await look('extra', 'not-held', 409);
  expect(run.cards_held).toEqual(['S1', 'S2', 'S3', 'S4']);
  await look('extra', 'S2');
  expect(run.cards_held).toEqual(['S1', 'S3', 'S4', 'extra']);
  await answer('enter');
  await look('S2', undefined, 409);
  await post(turn, input('test', ['S2']), 409);
  await post(turn, input('test', ['S1', 'S1']), 409);
  const request = input(`  argument\u0000${'x'.repeat(800)}`, ['S1']);
  vi.spyOn(MockPersona.prototype, 'debate').mockResolvedValueOnce({
    reply: 'Reply',
    tone: 'neutral',
    cited_keys: ['untrusted', key.cards.easy.chunkKey],
  });
  const result = await post(turn, request);
  expect(result.citations).toEqual([
    { key: key.cards.easy.chunkKey, label: 'Database label', url: 'https://example.org/page' },
  ]);
  expect(history.at(-1)?.input_text).toBe(`argument${'x'.repeat(592)}`);
  expect(run.cards_held).toEqual(['S3', 'S4', 'extra']);
  expect(await post(turn, request)).toEqual(result);
  await post(turn, input('reuse', ['S1']), 409);
  expect(run.secrets.turn).toBe(1);
  expect(history.at(-1)?.deltas).toMatchObject({
    base: key.topics.includes(run.secrets.topics[0]) ? 4.5 : 3,
  });
});
it('guards auth, stage, budget, daily cap and sequence, and replays the stored response across stages', async () => {
  expect((await start(new Request('https://example.org'))).status).toBe(401);
  await post(start, { mode: 'easy', active: [] }, 400);
  capped = true;
  await post(start, { mode: 'easy' }, 429);
  capped = false;
  budget = false;
  expect(await post(start, { mode: 'easy' }, 503)).toEqual({
    error: 'budget',
    line: { speaker: 'boss', text: 'The God of Comics is resting. Come back tomorrow.' },
  });
  budget = true;
  await post(start, { mode: 'easy' });
  const first = input('3');
  await post(turn, { ...first, seq: 1 }, 409);
  await post(turn, { ...first, stage: 'hall' }, 409);
  await post(turn, input('3', ['S1']), 409);
  // Owner decision (A7.4): a spent budget refuses new runs, not turns in progress.
  budget = false;
  const saved = await post(turn, first);
  expect(history).toHaveLength(1);
  expect(history[0].cost_usd).toBe(0);
  expect(await post(turn, { ...first, input: { text: 'different', via: 'voice' } })).toEqual(saved);
  await post(turn, { ...first, runId: crypto.randomUUID() }, 409);
  expect(history).toHaveLength(1);
  budget = true;
  expect((await answer('wrong')).outcome).toBe('thrown_out');
});

it('keeps the hand and expected sequence intact if the mock persona fails', async () => {
  await hall();
  await look('S1');
  await answer('enter');
  const request = input('argument', ['S1']);
  vi.spyOn(MockPersona.prototype, 'debate').mockRejectedValueOnce(new Error('unavailable'));
  await post(turn, request, 503);
  expect(run.cards_held).toEqual(['S1']);
  expect(run.seq).toBe(request.seq);
  expect(lease).toBeNull();
  await post(turn, request);
  expect(run.cards_held).toEqual([]);
  expect(run.seq).toBe(request.seq + 1);
});

it("records each turn's actual model cost as spend and stores it with the turn, even past the budget", async () => {
  await post(start, { mode: 'easy' });
  vi.spyOn(Meter.prototype, 'total', 'get').mockReturnValue(0.0042);
  budget = false;
  await answer('3');
  expect(recorded).toEqual([0.0042]);
  expect(history[0].cost_usd).toBe(0.0042);
  // A turn that fails after paying for model calls still records them.
  vi.spyOn(MockPersona.prototype, 'gate').mockRejectedValueOnce(new Error('unavailable'));
  await post(turn, input('Steve Rogers'), 503);
  expect(recorded).toEqual([0.0042, 0.0042]);
  expect(history).toHaveLength(1);
});

function throneTest() {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('AI_PROVIDER', 'gemini');
  vi.stubEnv('GEMINI_API_KEY', 'test-only');
  vi.spyOn(LibraryRetriever.prototype, 'debate').mockImplementation(async (value) => value);
  vi.spyOn(GeminiJudge.prototype, 'debate').mockImplementation(new MockJudge().debate);
  vi.spyOn(GeminiPersona.prototype, 'debate').mockImplementation(new MockPersona().debate);
  return vi.spyOn(console, 'info').mockImplementation(() => {});
}

it('requires auth, Easy, budget, daily allowance and Gemini on the public route', async () => {
  throneTest();
  await post(start, { mode: 'easy', start: 'throne' }, 400);
  await post(startThrone, { mode: 'hard' }, 400);
  await post(startThrone, { mode: 'easy', stage: 'hall' }, 400);
  expect((await startThrone(new Request('https://example.org'))).status).toBe(401);
  budget = false;
  expect(await post(startThrone, { mode: 'easy' }, 503)).toMatchObject({ error: 'budget' });
  budget = true;
  capped = true;
  await post(startThrone, { mode: 'easy' }, 429);
  vi.stubEnv('AI_PROVIDER', 'mock');
  expect(await post(startThrone, { mode: 'easy' }, 503)).toEqual({ error: 'gemini_required' });
  await post(turnThrone, {}, 503);
  vi.stubEnv('AI_PROVIDER', 'gemini');
  expect((await turnThrone(new Request('https://example.org'))).status).toBe(401);
  vi.stubGlobal('fetch', async () => Response.json({id: user, app_metadata: {provider: 'email'}}));
  await post(startThrone, { mode: 'easy' }, 401);
});

it.each(['counter', 'thrown_out'])(
  'plays Easy from the hall to %s with citations and replay-safe metering',
  async (end) => {
    const log = throneTest();
    await post(start, { mode: 'easy' });
    await post(turnThrone, input('3'), 409);
    const first = await post(startThrone, { mode: 'easy' });
    expect(first.lines).toEqual([
      { speaker: 'boss', text: "Let's get you thrown out of here in a minute." },
    ]);
    expect(first.stage).toBe('hall');
    expect(first.hint).toContain(
      content.biases.rotating.find((b) => b.id === run.secrets.hint)?.tells[0],
    );
    expect(new Set(run.secrets.topics).size).toBe(5);
    expect(run.secrets.topics.every((id) => /^E[1-7]$/.test(id))).toBe(true);
    const hand = ['S1', 'S2', 'S3', 'S4'];
    expect(first.cards.map((c: { id: string }) => c.id)).toEqual(hand);
    expect(first.cards[0].citations[0].label).toBe('Database label');
    expect(run.cards_held).toEqual([]);
    await post(turn, input(''), 409);
    let reply = await post(turnThrone, input(''));
    expect(reply.lines[0].text).toContain(currentTopic().question);
    expect(run.cards_held).toEqual(hand);
    vi.spyOn(Meter.prototype, 'total', 'get').mockReturnValue(0.005);
    for (let i = 0; i < 10 && reply.stage === 'debate'; i++) {
      const bias = end === 'counter' && !i ? run.secrets.hint : undefined;
      const body = input(argument(bias), i === 0 ? ['S1'] : []);
      reply = await post(turnThrone, body);
      expect(await post(turnThrone, body)).toEqual(reply);
      expect(log).toHaveBeenCalledTimes(i + 1);
      expect(history.at(-1)?.usage.elapsedMs).toBeGreaterThanOrEqual(0);
      if (!i) {
        expect(reply.citations[0].label).toBe('Database label');
        expect(run.cards_held).toEqual(hand.slice(1));
        await post(turnThrone, input('reuse', ['S1']), 409);
        expect(reply.bossState.eyes).toBe(bias ? 'wide' : 'open');
      }
    }
    expect(reply.stage).toBe(end);
    expect(run.secrets.throne?.usd).toBeCloseTo(run.secrets.turn * 0.005);
    if (end === 'counter') {
      expect(run.result).toBe('playtest');
      expect(reply.next).toBeUndefined();
      await pick('A', 409);
    } else {
      expect(run.secrets.turn).toBe(10);
      expect(run.ego).toBe(15);
      expect(reply.lines).toContainEqual({
        speaker: 'boss',
        text: "Facts. How quaint. You still don't know me.",
      });
      expect(reply.lines.at(-1).text).toContain("Time's up");
    }
  },
);
