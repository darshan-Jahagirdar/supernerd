import { z } from 'zod';
import { healthSchema } from './health.js';

const id = z.string().min(1);
const count = z.int().nonnegative();
const mode = z.enum(['easy', 'normal', 'hard']);
const runId = z.uuid();
const empty = z.strictObject({});
const audio = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('static'), src: id }),
  z.strictObject({ kind: z.literal('live'), token: id }),
]);
export const lineSchema = z.strictObject({
  speaker: z.enum(['boss', 'lauda', 'tersa', 'candela', 'system']),
  text: z.string(),
  surface: id.optional(),
  audio: audio.optional(),
});
export const bossStateSchema = z.strictObject({
  eyes: z.enum(['closed', 'open', 'wide']),
  crackLevel: count.max(4),
  halo: z.number().min(0).max(1),
});
export const citationSchema = z.strictObject({
  key: id,
  label: id,
  url: z.url({ protocol: /^https$/ }),
});
export type Line = z.infer<typeof lineSchema>;
export type BossState = z.infer<typeof bossStateSchema>;
export type Citation = z.infer<typeof citationSchema>;

export const handleSchema = z.string().regex(/^[A-Za-z0-9_]{3,20}$/);
export const handleRequest = z.strictObject({ handle: handleSchema });
export const meResponse = z.strictObject({
  handle: handleSchema.nullable(),
  runsLeft: count,
  libraryLeft: count,
  badges: z.array(id),
  pendingBossEvent: z.strictObject({ id: z.uuid(), name: id }).optional(),
});
export type Me = z.infer<typeof meResponse>;

const citations = z.array(citationSchema);
const lines = z.array(lineSchema);
const card = z.strictObject({ id, title: id, text: id, citations });
const choices = z.strictObject({ A: id, B: id, C: id, D: id });
const attack = z.strictObject({ attack: count, question: id, choices });
const outcome = id.optional();

// Request schemas cover the body or URL parameters. Binary responses are Blobs.
export const api = {
  'GET /api/health': { request: empty, response: healthSchema },
  'GET /api/me': { request: empty, response: meResponse },
  'POST /api/me/handle': { request: handleRequest, response: handleRequest },
  'POST /api/run/start': {
    request: z.strictObject({ mode }),
    response: z.strictObject({ runId, stage: id, lines, runsLeft: count }),
  },
  'POST /api/run/turn': {
    request: z.strictObject({
      runId,
      stage: id,
      seq: count,
      input: z.strictObject({ text: z.string(), via: z.enum(['voice', 'typed']) }),
      cardIds: z.array(id).max(4).optional(),
    }),
    response: z.strictObject({
      stage: id,
      seq: count,
      lines,
      reactions: z.array(id),
      bossState: bossStateSchema,
      citations,
      outcome,
      hint: id.optional(),
      next: attack.optional(),
    }),
  },
  'POST /api/run/inspect': {
    request: z.strictObject({
      runId,
      souvenirId: id,
      dropCardId: id.optional(),
      preview: z.boolean().optional(),
    }),
    response: z.strictObject({
      card: card.optional(),
      line: lineSchema.optional(),
      held: z.array(id).max(4).optional(),
    }),
  },
  'POST /api/run/counter': {
    request: z.strictObject({
      runId,
      attack: count,
      choice: z.enum(['A', 'B', 'C', 'D', 'timeout']),
    }),
    response: z.strictObject({
      correct: z.boolean(),
      hits: count,
      next: attack.optional(),
      outcome,
    }),
  },
  'POST /api/stt': {
    // Duration must also be checked against decoded media by the STT handler.
    request: z.instanceof(Blob).refine((b) => /^audio\/webm(;\s*codecs=opus)?$/i.test(b.type)),
    response: z.strictObject({ text: z.string() }),
  },
  'GET /api/tts': {
    request: z.strictObject({ t: id }),
    response: z.instanceof(Blob).refine((b) => b.type.startsWith('audio/')),
  },
  'POST /api/library/ask': {
    request: z.strictObject({ question: id, mode }),
    response: z.strictObject({
      theories: z.array(z.strictObject({ text: id, citations })),
      libraryLeft: count,
    }),
  },
  'GET /api/card/:runId.png': {
    request: z.strictObject({ runId }),
    response: z.instanceof(Blob).refine((b) => b.type === 'image/png'),
  },
  'GET /card/:runId': { request: z.strictObject({ runId }), response: id },
} as const;
