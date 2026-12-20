import { content, line } from '../content/index.js';
import type { Reaction } from '../../shared/content-schema.js';
import type { DebateInput, GateInput, Judge, Persona, Verdict } from './contracts.js';

// Deterministic fixture matching only. No score, bias ID or pass flag is
// accepted from a client. The criterion phrase stands in for a specific tell.
export class MockJudge implements Judge {
  async gate(input: GateInput) {
    const text = input.text.toLowerCase();
    switch (input.gate) {
      case 'lauda':
        return text === String(1 + input.challenge.claims.findIndex((c) => c.fake));
      case 'tersa':
        return input.challenge.answers.some((a) => a.toLowerCase() === text);
      case 'candela':
        return text.split(/\s+/).length >= 3 && text !== input.previous?.toLowerCase();
    }
  }
  async debate({ mode, text, topic }: DebateInput): Promise<Verdict> {
    const lower = text.toLowerCase();
    const matches = (s: string) => lower.includes(s.toLowerCase());
    const bias = [...content.biases.core, ...content.biases.rotating].find(
      (b) => b.criteria[mode] && matches(b.criteria[mode]),
    );
    const stance = !text
      ? 'empty'
      : lower === 'i agree' || lower === topic.stance.toLowerCase()
        ? 'agree'
        : lower === 'off topic'
          ? 'off_topic'
          : 'opposed';
    const fact_error = lower === 'false claim';
    const mark = stance !== 'opposed' || fact_error ? 0 : topic.strong.some(matches) ? 3 : 1;
    return {
      evidence: mark,
      rebuttal: mark,
      logic: mark,
      fact_error,
      stance,
      callout_bias_id: bias?.id ?? null,
      callout_reason: bias?.criteria[mode] ?? '',
      best_quote: text,
    };
  }
}
export class MockPersona implements Persona {
  async gate({ gate }: GateInput, passed: boolean) {
    return line(content.gatekeepers[gate][passed ? 'pass' : 'fail'][0]).text;
  }
  async debate(
    input: DebateInput,
    _verdict: Verdict,
    reactions: Reaction[],
  ): ReturnType<Persona['debate']> {
    const boss = content.boss;
    const reply = line(
      reactions.length ? boss.reactions[reactions[0]][0] : boss.keyLines.rebuttal,
    ).text;
    return {
      reply,
      cited_keys: input.cards.map((c) => c.citation.key),
      tone: reactions[0] ?? 'neutral',
    };
  }
}
