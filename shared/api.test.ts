import { expect, it } from 'vitest';
import { api, citationSchema, lineSchema } from './api.js';

it('keeps private state and future answers out of public responses', () => {
  const turn = api['POST /api/run/turn'].response;
  const bossState = { eyes: 'open', crackLevel: 4, halo: 0.5 };
  const body = { stage: 'gate', seq: 1, lines: [], reactions: [], bossState, citations: [] };
  expect(turn.safeParse(body).success).toBe(true);
  expect(turn.safeParse({ ...body, secrets: {} }).success).toBe(false);
  for (const extra of [{ ego: 1 }, { halo: 2 }, { crackLevel: 5 }]) {
    expect(turn.safeParse({ ...body, bossState: { ...bossState, ...extra } }).success).toBe(false);
  }
  const counter = api['POST /api/run/counter'].response;
  const next = { attack: 2, question: 'Which?', choices: { A: 'a', B: 'b', C: 'c', D: 'd' } };
  const reply = { correct: false, hits: 1, next };
  expect(counter.safeParse(reply).success).toBe(true);
  expect(counter.safeParse({ ...reply, next: { ...next, answer: 'D' } }).success).toBe(false);
});

it('validates links, audio variants, and the four-card ceiling', () => {
  const citation = { key: 'a', label: 'A', url: 'https://example.org/wiki/a' };
  expect(citationSchema.safeParse(citation).success).toBe(true);
  expect(citationSchema.safeParse({ ...citation, url: 'javascript:alert(1)' }).success).toBe(false);
  const line = { speaker: 'boss', text: 'Hello' };
  expect(lineSchema.safeParse({ ...line, audio: { kind: 'live', token: 'abc' } }).success).toBe(
    true,
  );
  expect(lineSchema.safeParse({ ...line, audio: { kind: 'live', src: 'a' } }).success).toBe(false);
  const request = api['POST /api/run/turn'].request;
  const input = {
    runId: crypto.randomUUID(),
    stage: 'gate',
    seq: 0,
    input: { text: 'hi', via: 'typed' },
  };
  expect(request.safeParse({ ...input, cardIds: ['a', 'b', 'c', 'd'] }).success).toBe(true);
  expect(request.safeParse({ ...input, cardIds: ['a', 'b', 'c', 'd', 'e'] }).success).toBe(false);
});
