import { z } from 'zod';

export const modes = ['easy', 'normal', 'hard'] as const;
export const modeSchema = z.enum(modes);
export type Mode = z.infer<typeof modeSchema>;
export const gates = ['lauda', 'tersa', 'candela'] as const;
export type Gate = (typeof gates)[number];
const speaker = z.enum(['boss', ...gates, 'system']);
const id = z.string().regex(/^[A-Za-z0-9_-]+$/);
const text = z.string().trim().min(1);
const chunkKey = z.string().regex(/^[a-f0-9]{40}$/);
const pool = z.array(text).min(1);
const keys = z.array(chunkKey).min(1);
const distinct = (items: string[]) => new Set(items).size === items.length;
const ids = z.array(id).refine(distinct);
const positive = z.int().positive();
const amount = z.number().nonnegative();
// thinkingLevel: optional Gemini thinking level for the tier (LOW keeps short
// persona replies from coming back as thinking only). Models differ in the levels they accept.
const tier = z.strictObject({
  model: text,
  thinkingLevel: z.enum(['MINIMAL', 'LOW', 'MEDIUM', 'HIGH']).optional(),
});
const rate = z.strictObject({ inputPerMillion: amount, outputPerMillion: amount });
export const configSchema = z.strictObject({
  caps: z.strictObject({
    runs: positive,
    library: positive,
    stt: positive,
    tts: positive,
    callsPerMinute: positive,
  }),
  scoring: z
    .strictObject({
      start: positive,
      floor: positive,
      evidence: amount,
      rebuttal: amount,
      logic: amount,
      core: positive,
      rotating: positive,
      factHeal: positive,
      missHeal: positive,
      cardEvidence: positive.max(3),
      cracks: z.array(positive).length(4),
    })
    .refine(
      (s) => s.floor < s.start && s.cracks.every((v, i) => v < (i ? s.cracks[i - 1] : s.start)),
      'Invalid floor or crack thresholds',
    ),
  counter: z.strictObject({ seconds: positive, hits: positive.max(4) }),
  tiers: z.strictObject({
    judge: tier,
    persona: tier,
    embedding: tier.extend({ dims: positive }),
  }),
  // USD per 1M tokens from the Gemini pricing page, checked on the given date.
  // A tier's model (or its MODEL_* override) must be listed here, or calls fail closed.
  prices: z.strictObject({ checked: z.iso.date(), rates: z.record(text, rate) }),
  retrieval: z.strictObject({ vector: amount, text: amount, k: positive.max(50) }),
  // Which judge and persona the run engine uses. "mock" keeps P16's deterministic
  // fixtures (tests, and a fallback if the model is unavailable). AI_PROVIDER overrides it.
  provider: z.enum(['gemini', 'mock']),
}).refine(
  (c) => Object.values(c.tiers).every((t) => t.model in c.prices.rates),
  'Every model tier needs a price',
);
export type Scoring = z.infer<typeof configSchema>['scoring'];

export const reactionSchema = z.enum(['smirk', 'burst', 'eyes', 'gloat', 'sheep', 'projecting']);
export type Reaction = z.infer<typeof reactionSchema>;
export const bossSchema = z.strictObject({
  persona: text,
  voiceGuide: text,
  keyLines: z.strictObject({ rebuttal: id, defeat: id, dismiss: id }),
  reactions: z.record(reactionSchema, z.array(id).min(1)),
  fallback: z.array(id).min(1),
  // The output check (A7.1 step 8) replaces a reply containing any of these,
  // matched case-insensitively on word boundaries. "boss" applies to him only.
  blocklist: z.strictObject({ boss: z.array(text), everyone: z.array(text) }),
});
const keeper = z.strictObject({
  persona: text,
  rubric: text,
  prompt: text,
  pass: z.array(id).min(1),
  fail: z.array(id).min(1),
  hintTemplates: pool,
});
export const gatekeepersSchema = z.record(z.enum(gates), keeper);
const biasSchema = z.strictObject({
  id,
  modes: z.array(modeSchema).min(1).refine(distinct),
  leaks: pool,
  tells: pool,
  criteria: z.partialRecord(modeSchema, text),
  topics: ids,
});
export type Bias = z.infer<typeof biasSchema>;
export const biasesSchema = z.strictObject({
  core: z.array(biasSchema).min(1),
  rotating: z.array(biasSchema).min(3),
});
const topicSchema = z.strictObject({
  id,
  question: text,
  stance: text,
  rationale: text,
  bestCase: z.strictObject({ boss: text, player: text }),
  evidence: z.partialRecord(modeSchema, z.strictObject({ boss: keys, player: keys })),
  biases: ids,
  strong: pool,
  dumb: pool,
});
export type Topic = z.infer<typeof topicSchema>;
export const topicsSchema = z.array(topicSchema).min(1);
const perMode = <T extends z.ZodType>(schema: T) => z.record(modeSchema, z.array(schema).min(1));
export const laudaSchema = perMode(
  z.strictObject({
    id,
    claims: z
      .array(z.strictObject({ text, fake: z.boolean() }))
      .length(3)
      .refine((a) => a.filter((c) => c.fake).length === 1, 'Expected one fake'),
    why: text,
  }),
);
export const tersaSchema = perMode(
  z.strictObject({
    id,
    clues: z.array(text).length(3),
    answers: pool,
  }),
);
export const candelaSchema = perMode(z.strictObject({ id, prompt: text, pushbacks: pool }));
const card = z.strictObject({ text, chunkKey });
const souvenir = z.strictObject({
  id,
  name: text,
  anchor: id,
  treatment: text,
  blurb: text,
  topics: ids,
});
export const souvenirsSchema = z
  .array(
    z.discriminatedUnion('sealed', [
      souvenir.extend({ sealed: z.literal(true), line: id }),
      souvenir.extend({ sealed: z.literal(false), cards: z.partialRecord(modeSchema, card).optional() }),
    ]),
  )
  .min(1);
const counterSchema = z.strictObject({
  id,
  souvenirId: id,
  question: text,
  choices: z
    .strictObject({ A: text, B: text, C: text, D: text })
    .refine((c) => distinct(Object.values(c))),
  correct: z.enum(['A', 'B', 'C', 'D']),
  justification: text,
  chunkKey,
});
export type Counter = z.infer<typeof counterSchema>;
export const countersSchema = z.record(modeSchema, z.array(counterSchema).min(4));
export const voicesSchema = z.record(
  z.enum(['boss', ...gates]),
  z.strictObject({ voice: text, style: text }),
);
export const linesSchema = z.array(z.strictObject({ id, speaker, text })).min(1);

export const contentSchema = z.strictObject({
  config: configSchema,
  boss: bossSchema,
  gatekeepers: gatekeepersSchema,
  biases: biasesSchema,
  topics: z.record(modeSchema, topicsSchema),
  challenges: z.strictObject({ lauda: laudaSchema, tersa: tersaSchema, candela: candelaSchema }),
  souvenirs: souvenirsSchema,
  counters: countersSchema,
  voices: voicesSchema,
  lines: linesSchema,
});
export type Content = z.infer<typeof contentSchema>;
