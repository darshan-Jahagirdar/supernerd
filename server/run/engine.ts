import { distinctCitations } from '../../shared/throne.js';
import type { Line } from '../../shared/api.js';
import type { Gate, Mode } from '../../shared/content-schema.js';
import { verdictSchema, type DebateInput, type GateInput } from '../ai/contracts.js';
import { type Ai, createAi, Meter } from '../ai/index.js';
import { content, line } from '../content/index.js';
import { play } from './cards.js';
import { nextAttack } from './counter.js';
import { bossState, scoreTurn } from './scoring.js';
import { availableTopics, selectRun } from './selection.js';
import { finish, RunError, type Journal, type Reply, type Run, type Turn } from './state.js';

const { config, challenges, gatekeepers, biases, boss } = content;

function selected<T extends { id: string }>(items: T[], id: string) {
  const item = items.find((i) => i.id === id);
  if (!item) throw new Error(`Missing selection ${id}`);
  return item;
}
function gateInput({ mode, secrets: s }: Run, gate: Gate, text: string): GateInput {
  const common = { mode, text, rubric: gatekeepers[gate].rubric };
  switch (gate) {
    case 'lauda':
      return { ...common, gate, challenge: selected(challenges.lauda[mode], s.lauda) };
    case 'tersa':
      return { ...common, gate, challenge: selected(challenges.tersa[mode], s.tersa) };
    case 'candela':
      return {
        ...common,
        gate,
        challenge: selected(challenges.candela[mode], s.candela),
        previous: s.previous,
      };
  }
}
function prompt(run: Run, gate: Gate): Line {
  const input = gateInput(run, gate, '');
  switch (input.gate) {
    case 'lauda':
      return {
        speaker: gate,
        text: [
          gatekeepers.lauda.prompt,
          ...input.challenge.claims.map((c, i) => `${i + 1}. ${c.text}`),
        ].join('\n'),
      };
    case 'tersa':
      return {
        speaker: gate,
        text: [gatekeepers.tersa.prompt, ...input.challenge.clues].join('\n'),
      };
    case 'candela':
      return {
        speaker: gate,
        text: [input.challenge.prompt, gatekeepers.candela.prompt].join(' '),
      };
  }
}
export function begin(mode: Mode, recent: string[], pool = content) {
  const run: Run = {
    id: crypto.randomUUID(),
    mode,
    stage: 'lauda',
    seq: 0,
    ego: config.scoring.start,
    cards_held: [],
    result: null,
    secrets: {
      ...selectRun(pool, mode, recent),
      called: [],
      turn: 0,
      lastClaim: '',
      attack: 0,
      deadline: 0,
      hits: 0,
    },
  };
  return { run, lines: [prompt(run, 'lauda')] };
}

export function candelaHint(run: Run) {
  const hint = selected(biases.rotating, run.secrets.hint);
  return gatekeepers.candela.hintTemplates[0].replace('{tell}', hint.tells[0]);
}

async function gateTurn(ai: Ai, run: Run, gate: Gate, text: string, response: Reply) {
  const input = await ai.retriever.gate(gateInput(run, gate, text));
  const passed = await ai.judge.gate(input);
  if (passed && input.gate === 'candela' && !input.previous) {
    run.secrets.previous = text;
    response.lines.push({ speaker: gate, text: input.challenge.pushbacks[0] });
    return { passed };
  }
  response.lines.push({ speaker: gate, text: await ai.persona.gate(input, passed) });
  if (!passed) response.outcome = finish(run, 'thrown_out');
  else if (gate === 'candela') {
    response.hint = candelaHint(run);
    run.stage = 'hall';
  } else {
    run.stage = gate === 'lauda' ? 'tersa' : 'candela';
    response.lines.push(prompt(run, run.stage));
  }
  return { passed };
}

function currentTopic({ mode, secrets: s }: Run) {
  return selected(availableTopics(content, mode), s.topics[Math.floor(s.turn / 2)]);
}
function ask(run: Run): Line {
  const topic = currentTopic(run);
  const tells = biases.rotating
    .filter((b) => run.secrets.active.includes(b.id) && topic.biases.includes(b.id))
    .map((b) => b.leaks[0]);
  run.secrets.lastClaim = [topic.stance, ...tells].join(' ');
  return { speaker: 'boss', text: `${topic.question} ${run.secrets.lastClaim}` };
}

async function debate(ai: Ai, run: Run, text: string, ids: string[], response: Reply) {
  const { mode, secrets: s } = run;
  const topic = currentTopic(run);
  const { cards, relevant } = await play(run, ids, topic.id);
  const input: DebateInput = await ai.retriever.debate({
    mode,
    text,
    topic,
    cards: cards.map((c) => ({ ...c, mode })),
    lastClaim: s.lastClaim,
    snippets: [],
    verify: [],
    // The judge sees every bias of the mode, so a callout of an inactive one can
    // be named and played as "projecting"; the persona acts out only this run's.
    biases: [...biases.core, ...biases.rotating].filter((b) => b.modes.includes(mode)),
    acted: [...biases.core, ...biases.rotating.filter((b) => s.active.includes(b.id))],
  });
  const verdict = verdictSchema.parse(await ai.judge.debate(input));
  const before = run.ego;
  const score = scoreTurn(
    {
      ego: before,
      called: s.called,
      listening: s.listening,
      active: s.active,
      core: biases.core.map((b) => b.id),
    },
    verdict,
    relevant,
    config.scoring,
  );
  const { reply, cited_keys } = await ai.persona.debate(input, verdict, score.reactions);
  response.citations = distinctCitations(
    [...cards, ...input.snippets].map((s) => s.citation).filter((c) => cited_keys.includes(c.key)),
  );
  response.lines.push({ speaker: 'boss', text: reply });
  const gloat = line('boss-floor-01');
  if (score.reactions.includes('gloat') && !reply.includes(gloat.text)) response.lines.push(gloat);
  response.reactions = score.reactions;
  response.bossState = score.boss;
  s.lastClaim = reply;
  run.ego = score.ego;
  s.called = score.called;
  s.listening = score.listening;
  s.turn++;
  if (score.won) {
    response.lines.push(line(boss.keyLines.defeat));
    run.stage = 'counter';
    if (s.throne) run.result = 'playtest';
    else response.next = nextAttack(run);
  } else if (s.turn === s.topics.length * 2) {
    response.lines.push(line(boss.keyLines.dismiss));
    response.outcome = finish(run, 'thrown_out');
  } else if (s.turn % 2 === 0) response.lines.push(ask(run));
  return {
    verdict,
    deltas: {
      before,
      after: run.ego,
      base: score.base,
      bonus: score.bonus,
      heal: score.heal,
      cardIds: ids,
    },
  };
}

export async function advance(run: Run, turn: Turn, meter = new Meter()): Promise<Journal> {
  const ai = createAi(meter);
  const { stage, seq, cardIds = [] } = turn;
  if (stage !== run.stage || seq !== run.seq) throw new RunError('unexpected_turn');
  if (stage !== 'debate' && cardIds.length) throw new RunError('invalid_cards');
  const text = Array.from(turn.input.text.replace(/\p{Cc}/gu, '').trim())
    .slice(0, 600)
    .join('');
  const response: Reply = {
    stage,
    seq,
    lines: [],
    reactions: [],
    citations: [],
    bossState: bossState(run.ego, config.scoring),
  };
  const journal: Journal = {
    stage,
    input_text: text,
    response,
    verdict: null,
    deltas: {},
    usage: { inputTokens: 0, outputTokens: 0 },
    cost_usd: 0,
  };
  switch (run.stage) {
    case 'lauda':
    case 'tersa':
    case 'candela':
      journal.verdict = await gateTurn(ai, run, run.stage, text, response);
      break;
    case 'hall':
      // sn_start_run creates an empty hand. Deal on the first leased save.
      if (run.secrets.throne) run.cards_held = [...run.secrets.throne.hand];
      run.stage = 'debate';
      response.lines.push(ask(run));
      break;
    case 'debate':
      Object.assign(journal, await debate(ai, run, text, cardIds, response));
      break;
    default:
      throw new RunError('wrong_stage');
  }
  response.stage = run.stage;
  // A7.4: every model call's tokens and actual cost, stored with the turn.
  journal.usage = {
    inputTokens: meter.calls.reduce((n, c) => n + c.inputTokens, 0),
    outputTokens: meter.calls.reduce((n, c) => n + c.outputTokens, 0),
  };
  journal.cost_usd = meter.total;
  return journal;
}
