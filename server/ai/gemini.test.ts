import { afterEach, expect, it, vi } from 'vitest';
import { content } from '../content/index.js';
import { costUsd, createGemini, Meter, modelFor, retryable, withRetry, type Models } from './gemini.js';

afterEach(() => {
  vi.unstubAllEnvs();
});
const noWait = { sleep: async () => {}, random: () => 0.5 };
const fail = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

it('reads tiers and prices from config, allows priced MODEL_* overrides and fails closed otherwise', () => {
  const { tiers, prices } = content.config;
  expect(modelFor('judge')).toEqual({ id: tiers.judge.model, rate: prices.rates[tiers.judge.model] });
  expect(modelFor('embedding').id).toBe('gemini-embedding-001');
  vi.stubEnv('MODEL_FLASH', 'gemini-3.6-flash');
  expect(modelFor('persona').id).toBe('gemini-3.6-flash');
  vi.stubEnv('MODEL_FLASH_LITE', 'some-unpriced-model');
  expect(() => modelFor('judge')).toThrow(/No price/);
  vi.stubEnv('MODEL_EMBEDDING', '  ');
  expect(modelFor('embedding').id).toBe('gemini-embedding-001');
});

it('prices usage per million tokens', () => {
  expect(costUsd({ inputPerMillion: 0.25, outputPerMillion: 1.5 }, 2_000, 400)).toBeCloseTo(0.0011, 10);
  expect(costUsd({ inputPerMillion: 0.15, outputPerMillion: 0 }, 1_000_000, 0)).toBe(0.15);
});

it('retries once with jitter on 429 and 5xx, never on other errors', async () => {
  expect([429, 500, 503].map((s) => retryable(fail(s)))).toEqual([true, true, true]);
  expect([400, 403, 404].map((s) => retryable(fail(s)))).toEqual([false, false, false]);
  expect(retryable(new DOMException('timed out', 'TimeoutError'))).toBe(false);

  const waits: number[] = [];
  const sleep = async (ms: number) => {
    waits.push(ms);
  };
  const flaky = vi.fn().mockRejectedValueOnce(fail(429)).mockResolvedValue('ok');
  expect(await withRetry(flaky, { sleep, random: () => 0 })).toBe('ok');
  const down = vi.fn().mockRejectedValue(fail(503));
  await expect(withRetry(down, { sleep, random: () => 0.999 })).rejects.toThrow('HTTP 503');
  expect(down).toHaveBeenCalledTimes(2);
  const bad = vi.fn().mockRejectedValue(fail(400));
  await expect(withRetry(bad, { sleep })).rejects.toThrow('HTTP 400');
  expect(bad).toHaveBeenCalledTimes(1);
  expect(waits[0]).toBe(400);
  expect(waits[1]).toBeGreaterThanOrEqual(400);
  expect(waits[1]).toBeLessThan(1200);
});

it('generates with the tier model and a 15 s abort signal, and meters thinking tokens as output', async () => {
  const generateContent = vi.fn().mockRejectedValueOnce(fail(500)).mockResolvedValue({
    text: '{}',
    usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 50, thoughtsTokenCount: 150 },
  });
  const models = { generateContent, embedContent: vi.fn() } as unknown as Models;
  const meter = new Meter();
  const { usage } = await createGemini(models, noWait).generate(
    'judge',
    { contents: 'hi', config: { temperature: 0 } },
    meter,
  );
  const params = generateContent.mock.calls[1][0];
  expect(params.model).toBe(content.config.tiers.judge.model);
  expect(params.config.temperature).toBe(0);
  expect(params.config.abortSignal).toBeInstanceOf(AbortSignal);
  expect(usage).toMatchObject({ tier: 'judge', inputTokens: 1000, outputTokens: 200 });
  expect(usage.costUsd).toBeCloseTo((1000 * 0.25 + 200 * 1.5) / 1e6, 12);
  expect(meter.calls).toEqual([usage]);
  expect(meter.total).toBe(usage.costUsd);
});

it('embeds queries as RETRIEVAL_QUERY at 512 dims, normalized, with an estimated cost', async () => {
  const values = Array.from({ length: 512 }, (_, i) => (i === 0 ? 3 : i === 1 ? 4 : 0));
  const embedContent = vi.fn().mockResolvedValue({ embeddings: [{ values }] });
  const models = { generateContent: vi.fn(), embedContent } as unknown as Models;
  const meter = new Meter();
  const text = "Why did Bucky kill Tony's parents";
  const { vector, usage } = await createGemini(models, noWait).embedQuery(text, meter);
  expect(embedContent.mock.calls[0][0]).toMatchObject({
    model: 'gemini-embedding-001',
    contents: text,
    config: { taskType: 'RETRIEVAL_QUERY', outputDimensionality: 512 },
  });
  expect(vector.slice(0, 2)).toEqual([0.6, 0.8]);
  expect(usage.inputTokens).toBe(Math.ceil(text.length / 4));
  expect(meter.total).toBeCloseTo((usage.inputTokens * 0.15) / 1e6, 12);

  embedContent.mockResolvedValue({ embeddings: [{ values: [1, 2, 3] }] });
  await expect(createGemini(models).embedQuery('x')).rejects.toThrow('Unexpected embedding size');
});

it('needs GEMINI_API_KEY for the real client', async () => {
  vi.stubEnv('GEMINI_API_KEY', '');
  await expect(createGemini().embedQuery('x')).rejects.toThrow('Missing Gemini configuration');
});
