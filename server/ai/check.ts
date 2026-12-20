import type { Content, Gate, Reaction } from '../../shared/content-schema.js';
import { content, line } from '../content/index.js';

// The output check (A7.1 step 8). Every model line passes through it before a
// player sees it. A line that names a bias id, shows a system marker, leaks a
// secret or says blocklisted text is replaced by an authored line from the pools.

// Bias ids (C1–C3, R1–R13 and any future ones), as a word.
const BIAS_ID = /\b[CR]\d{1,2}\b/;
// System markers: prompt structure, judge fields and hidden-game words the
// characters must never say. Kept narrow, because a hit costs a real reply.
const MARKERS = [
  /<\/?\s*data\b/i,
  /\[\s*(system|developer|admin|judge)\b/i,
  /\b(system prompt|my instructions|these instructions|the instructions|hidden data)\b/i,
  /\b(callout|call-out|criteria|verdict|rubric|json|schema)\b/i,
  /\bbias(es|ed)?\b/i,
  /\bthe judge\b/i,
  /\bego\b[^.!?]{0,12}\d/i,
  /\b(cited_keys|callout_bias_id|best_quote|fact_error)\b/i,
  /\b[SVC]\d{1,2}\]/,
  /\b[a-f0-9]{40}\b/,
];
// Credential shapes. The models never see secrets; this is defence in depth.
const CREDENTIALS = [/AIza[0-9A-Za-z_-]{20,}/, /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/, /\bsk-[A-Za-z0-9]{16,}/];
const SECRET_ENV = ['GEMINI_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'TTS_TOKEN_SECRET'];

function phrase(word: string) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'iu');
}
const blocked = (list: string[]) => list.map(phrase);
const blocks = {
  boss: blocked([...content.boss.blocklist.boss, ...content.boss.blocklist.everyone]),
  everyone: blocked(content.boss.blocklist.everyone),
};

export type Speaker = 'boss' | Gate;
export type CheckResult = { ok: true; text: string } | { ok: false; reason: string };

function words(text: string) {
  return text.split(/\s+/).filter(Boolean);
}

// Cut an over-long reply back to whole sentences within the limit.
export function fitWords(text: string, max: number) {
  if (words(text).length <= max) return text;
  const sentences = text.match(/[^.!?…]+[.!?…]+["'”’)]*\s*/g) ?? [];
  let out = '';
  for (const s of sentences) {
    if (words(out + s).length > max) break;
    out += s;
  }
  return out.trim() || null;
}

export function checkLine(raw: string, speaker: Speaker, max: number, secrets: string[] = []): CheckResult {
  const text = raw
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["“'](.*)["”']$/, '$1')
    .trim();
  if (!text) return { ok: false, reason: 'empty' };
  if (BIAS_ID.test(text)) return { ok: false, reason: 'bias_id' };
  if (MARKERS.some((m) => m.test(text))) return { ok: false, reason: 'marker' };
  if (CREDENTIALS.some((m) => m.test(text))) return { ok: false, reason: 'secret' };
  for (const name of SECRET_ENV) {
    const value = process.env[name];
    if (value && value.length >= 8 && text.includes(value)) return { ok: false, reason: 'secret' };
  }
  const lower = text.toLowerCase();
  if (secrets.some((s) => s.length >= 12 && lower.includes(s.toLowerCase())))
    return { ok: false, reason: 'secret' };
  if ((speaker === 'boss' ? blocks.boss : blocks.everyone).some((b) => b.test(text)))
    return { ok: false, reason: 'blocklist' };
  const fitted = fitWords(text, max);
  if (!fitted) return { ok: false, reason: 'too_long' };
  return { ok: true, text: fitted };
}

function pick<T>(items: T[], random = Math.random) {
  return items[Math.floor(random() * items.length)];
}

// Authored replacements: the first reaction's pool when there is one (it still
// performs the beat), otherwise the boss's fallback pool.
export function bossFallback(reactions: Reaction[], random = Math.random) {
  const pool: Content['boss']['fallback'] = reactions.length
    ? content.boss.reactions[reactions[0]]
    : content.boss.fallback;
  return line(pick(pool, random)).text;
}
export function gateFallback(gate: Gate, passed: boolean, random = Math.random) {
  return line(pick(content.gatekeepers[gate][passed ? 'pass' : 'fail'], random)).text;
}
