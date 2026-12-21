import './transport.js';
import {
  GoogleGenAI,
  type EmbedContentParameters,
  type EmbedContentResponse,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import { content } from '../content/index.js';

// Gemini client for the server (A7.2, A7.4). Model IDs and prices live in
// content/config.json; MODEL_* env vars can swap a tier's model without code
// changes, but only to a model that has a price there (otherwise calls fail closed).

export type Tier = 'judge' | 'persona' | 'embedding';
const overrides: Record<Tier, string> = {
  judge: 'MODEL_FLASH_LITE',
  persona: 'MODEL_FLASH',
  embedding: 'MODEL_EMBEDDING',
};
export const TIMEOUT_MS = 15_000;

export type Rate = { inputPerMillion: number; outputPerMillion: number };
export type Usage = { tier: Tier; model: string; inputTokens: number; outputTokens: number; costUsd: number };

export function modelFor(tier: Tier) {
  const id = process.env[overrides[tier]]?.trim() || content.config.tiers[tier].model;
  const rate = content.config.prices.rates[id];
  if (!rate) throw new Error(`No price configured for the ${tier} tier's model`);
  return { id, rate };
}

export function costUsd(rate: Rate, inputTokens: number, outputTokens: number) {
  return (inputTokens * rate.inputPerMillion + outputTokens * rate.outputPerMillion) / 1e6;
}

// Collects the usage of every call in one turn or job. The caller records
// meter.total with server/limits recordSpend() and stores it as the turn's cost_usd.
export class Meter {
  readonly calls: Usage[] = [];
  search: 'skipped' | 'ok' | 'failed' = 'skipped';
  add(usage: Usage) {
    this.calls.push(usage);
  }
  get total() {
    return this.calls.reduce((sum, c) => sum + c.costUsd, 0);
  }
}

export function retryable(error: unknown) {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && (status === 429 || (status >= 500 && status < 600));
}

type Options = { sleep?: (ms: number) => Promise<void>; random?: () => number };
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// One retry, after 400–1200 ms of jitter, on 429 or 5xx only. Timeouts are not retried.
export async function withRetry<T>(work: () => Promise<T>, opts: Options = {}): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!retryable(error)) throw error;
    await (opts.sleep ?? pause)(400 + Math.floor((opts.random ?? Math.random)() * 800));
    return work();
  }
}

export type Models = {
  generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse>;
  embedContent(params: EmbedContentParameters): Promise<EmbedContentResponse>;
};

let shared: Models | undefined;
function defaultModels(): Models {
  if (shared) return shared;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Missing Gemini configuration');
  // The SDK's own retries are off (attempts: 1), so withRetry decides.
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: TIMEOUT_MS, retryOptions: { attempts: 1 } },
  });
  shared = ai.models;
  return shared;
}

export function normalize(values: number[]) {
  const norm = Math.hypot(...values);
  if (!(norm > 0)) throw new Error('Zero embedding');
  return values.map((v) => v / norm);
}

export function createGemini(models?: Models, opts: Options = {}) {
  const api = () => models ?? defaultModels();
  return {
    async generate(
      tier: Exclude<Tier, 'embedding'>,
      request: Omit<GenerateContentParameters, 'model'>,
      meter?: Meter,
    ) {
      const { id, rate } = modelFor(tier);
      const response = await withRetry(
        () =>
          api().generateContent({
            ...request,
            model: id,
            config: { ...request.config, abortSignal: AbortSignal.timeout(TIMEOUT_MS) },
          }),
        opts,
      );
      const u = response.usageMetadata ?? {};
      // Output is billed including thinking tokens; tool-use prompts are billed as input.
      const inputTokens = (u.promptTokenCount ?? 0) + (u.toolUsePromptTokenCount ?? 0);
      const outputTokens = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
      const usage: Usage = {
        tier,
        model: id,
        inputTokens,
        outputTokens,
        costUsd: costUsd(rate, inputTokens, outputTokens),
      };
      meter?.add(usage);
      return { response, usage };
    },

    // Query embedding for match_chunks: same model as the stored chunks (D7),
    // RETRIEVAL_QUERY, config dims (512), L2-normalized.
    async embedQuery(text: string, meter?: Meter) {
      const { id, rate } = modelFor('embedding');
      const dims = content.config.tiers.embedding.dims;
      const response = await withRetry(
        () =>
          api().embedContent({
            model: id,
            contents: text,
            config: {
              taskType: 'RETRIEVAL_QUERY',
              outputDimensionality: dims,
              abortSignal: AbortSignal.timeout(TIMEOUT_MS),
            },
          }),
        opts,
      );
      const values = response.embeddings?.[0]?.values;
      if (!values || values.length !== dims) throw new Error('Unexpected embedding size');
      // The Gemini API returns no token count for embeddings. chars/4 overestimates
      // (P05 measured real tokens at 0.85 × chars/4), so the recorded cost errs high.
      const inputTokens = Math.ceil(text.length / 4);
      const usage: Usage = {
        tier: 'embedding',
        model: id,
        inputTokens,
        outputTokens: 0,
        costUsd: costUsd(rate, inputTokens, 0),
      };
      meter?.add(usage);
      return { vector: normalize(values), usage };
    },
  };
}
export type Gemini = ReturnType<typeof createGemini>;
