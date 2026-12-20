import { type GenerateContentResponse, ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import type { Reaction } from '../../shared/content-schema.js';
import { content } from '../content/index.js';
import { bossFallback, checkLine, gateFallback } from './check.js';
import {
  verdictSchema,
  type DebateInput,
  type GateInput,
  type Judge,
  type Persona,
  type PersonaReply,
  type Verdict,
} from './contracts.js';
import { createGemini, type Gemini, type Meter } from './gemini.js';
import {
  gateJudgeSchema,
  gateJudgeSystem,
  gatePersonaSystem,
  gateWords,
  judgeDebate,
  judgeGate,
  judgeSchema,
  judgeSystem,
  MAX_WORDS,
  personaDebate,
  personaGate,
  personaSchema,
  personaSystem,
} from './prompts.js';

// The real judge and persona (A7.1 steps 4, 6 and 8) behind the P16 interfaces.
// Every call's usage goes to the turn's Meter, which the route records as spend.

function thinking(tier: 'judge' | 'persona') {
  const level = content.config.tiers[tier].thinkingLevel;
  return level ? { thinkingConfig: { thinkingLevel: ThinkingLevel[level] } } : {};
}

function parseJson(response: GenerateContentResponse) {
  const text = response.text?.trim();
  if (!text) return null;
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')) as unknown;
  } catch {
    return null;
  }
}

const rawVerdict = z.object({
  stance: z.enum(['opposed', 'agree', 'off_topic', 'empty']),
  evidence: z.number(),
  rebuttal: z.number(),
  logic: z.number(),
  fact_error: z.boolean(),
  callout_bias_id: z.string(),
  callout_reason: z.string(),
  best_quote: z.string(),
});
const rawGate = z.object({ passed: z.boolean(), reason: z.string() });
const rawReply = z.object({
  reply: z.string(),
  cited_keys: z.array(z.string()),
  tone: z.string(),
});

const clamp = (n: number) => Math.min(3, Math.max(0, Math.round(n)));

// The server never trusts the model's numbers or ids: marks are clamped to 0–3,
// a miss scores zero and an id outside the mode's biases becomes no callout.
export function toVerdict(raw: z.infer<typeof rawVerdict>, ids: string[]): Verdict {
  const miss = raw.stance !== 'opposed';
  const id = !miss && ids.includes(raw.callout_bias_id) ? raw.callout_bias_id : null;
  return verdictSchema.parse({
    stance: raw.stance,
    evidence: miss ? 0 : clamp(raw.evidence),
    rebuttal: miss ? 0 : clamp(raw.rebuttal),
    logic: miss ? 0 : clamp(raw.logic),
    fact_error: miss ? false : raw.fact_error,
    callout_bias_id: id,
    callout_reason: id ? raw.callout_reason.slice(0, 300) : '',
    best_quote: raw.best_quote.slice(0, 200),
  });
}

export class GeminiJudge implements Judge {
  constructor(
    private readonly meter: Meter,
    private readonly gemini: Gemini = createGemini(),
  ) {}

  // Temperature 0, schema-limited JSON. One more attempt if the JSON is unusable;
  // after that the turn fails (503) and the player can resend the same seq.
  private async ask<T>(system: string, prompt: string, schema: object, parse: (v: unknown) => T | null) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { response } = await this.gemini.generate(
        'judge',
        {
          contents: prompt,
          config: {
            systemInstruction: system,
            temperature: 0,
            // Thinking tokens count against this cap; too low and the JSON never arrives.
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            ...thinking('judge'),
          },
        },
        this.meter,
      );
      const value = parse(parseJson(response));
      if (value !== null) return value;
      console.error('judge reply unusable', response.candidates?.[0]?.finishReason ?? 'unknown');
    }
    throw new Error('Judge returned no usable verdict');
  }

  async debate(input: DebateInput): Promise<Verdict> {
    const ids = input.biases.filter((b) => b.criteria[input.mode]).map((b) => b.id);
    return this.ask(judgeSystem(), judgeDebate(input), judgeSchema(ids), (v) => {
      const raw = rawVerdict.safeParse(v);
      return raw.success ? toVerdict(raw.data, ids) : null;
    });
  }

  async gate(input: GateInput): Promise<boolean> {
    if (!input.text.trim()) return false;
    return this.ask(gateJudgeSystem(), judgeGate(input), gateJudgeSchema, (v) => {
      const raw = rawGate.safeParse(v);
      return raw.success ? raw.data.passed : null;
    });
  }
}

export class GeminiPersona implements Persona {
  // The last raw model reply, before the output check (evals compare the two).
  lastRaw: string | null = null;
  constructor(
    private readonly meter: Meter,
    private readonly gemini: Gemini = createGemini(),
    private readonly random: () => number = Math.random,
  ) {}

  // Temperature ≈ 0.8 with a capped thinking level. If the text still comes back
  // empty (all thinking), retry once with thinking off; then the caller falls back.
  private async speak(system: string, prompt: string, schema: object) {
    const base = {
      systemInstruction: system,
      temperature: 0.8,
      maxOutputTokens: 1024,
      responseMimeType: 'application/json',
      responseJsonSchema: schema,
    };
    this.lastRaw = null;
    const configs = [
      { ...base, ...thinking('persona') },
      { ...base, thinkingConfig: { thinkingBudget: 0 } },
    ];
    for (const config of configs) {
      const { response } = await this.gemini.generate('persona', { contents: prompt, config }, this.meter);
      const raw = rawReply.safeParse(parseJson(response));
      if (raw.success && raw.data.reply.trim()) {
        this.lastRaw = raw.data.reply;
        return raw.data;
      }
    }
    return null;
  }

  async debate(input: DebateInput, _verdict: Verdict, reactions: Reaction[]): Promise<PersonaReply> {
    const { prompt, refs } = personaDebate(input, _verdict, reactions);
    let raw: z.infer<typeof rawReply> | null = null;
    try {
      raw = await this.speak(personaSystem(input), prompt, personaSchema([...refs.keys()]));
    } catch (error) {
      // The turn is already scored; a persona outage costs only the line.
      console.error('persona call failed', (error as { status?: number }).status ?? 'error');
    }
    const checked = raw ? checkLine(raw.reply, 'boss', MAX_WORDS) : null;
    if (!raw || !checked?.ok)
      return { reply: bossFallback(reactions, this.random), cited_keys: [], tone: reactions[0] ?? 'cold' };
    const cited = [...new Set(raw.cited_keys)]
      .map((ref) => refs.get(ref))
      .filter((k): k is string => Boolean(k));
    return { reply: checked.text, cited_keys: cited, tone: raw.tone.slice(0, 20) };
  }

  async gate(input: GateInput, passed: boolean): Promise<string> {
    let raw: z.infer<typeof rawReply> | null = null;
    try {
      raw = await this.speak(gatePersonaSystem(input.gate), personaGate(input, passed), personaSchema([]));
    } catch (error) {
      console.error('gate persona call failed', (error as { status?: number }).status ?? 'error');
    }
    const secrets = input.gate === 'lauda' && !passed ? [input.challenge.why] : [];
    const checked = raw ? checkLine(raw.reply, input.gate, gateWords[input.gate], secrets) : null;
    return checked?.ok ? checked.text : gateFallback(input.gate, passed, this.random);
  }
}
