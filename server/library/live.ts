// P17a live check against the shared Supabase project and the Gemini API.
//   npm run library:live              six P05 smoke queries + citations (embeddings only)
//   npm run library:live -- --models  also one tiny generation call per text tier
// Read-only on the database. Spend is printed, not written to spend_daily: dev
// jobs count against the Gemini project cap, not the app's daily budget (A7.4).
import { citationSchema } from '../../shared/api.js';
import { modes, type Mode } from '../../shared/content-schema.js';
import { content } from '../content/index.js';
import { createGemini, Meter, modelFor } from '../ai/gemini.js';
import { citations, evidencePack, retrieve } from './index.js';

const smoke: [Mode, string][] = [
  ['easy', "Why did Bucky kill Tony's parents"],
  ['easy', 'What happened when Thanos snapped his fingers with the Infinity Gauntlet'],
  ['normal', 'How did Jean Grey become the Dark Phoenix'],
  ['normal', 'Who is Laura and how is she connected to Logan'],
  ['hard', 'Why did Cyclops and Wolverine split the X-Men in Schism'],
  ['hard', 'What happened when the Phoenix Force possessed Cyclops during Avengers vs. X-Men'],
];

const meter = new Meter();
const gemini = createGemini();
const failures: string[] = [];
const count = (list: { mode: Mode }[]) =>
  Object.fromEntries(modes.map((m) => [m, list.filter((s) => s.mode === m).length]));

if (process.argv.includes('--models')) {
  for (const tier of ['judge', 'persona'] as const) {
    const { response, usage } = await gemini.generate(
      tier,
      { contents: 'Reply with the single word OK.', config: { maxOutputTokens: 16, temperature: 0 } },
      meter,
    );
    console.log(
      `[model] ${tier}: ${usage.model} replied ${JSON.stringify((response.text ?? '').trim().slice(0, 20))}` +
        ` (in ${usage.inputTokens}, out ${usage.outputTokens}, $${usage.costUsd.toFixed(6)})`,
    );
  }
}
console.log(`[model] embedding: ${modelFor('embedding').id} @ ${content.config.tiers.embedding.dims} dims`);

for (const [mode, query] of smoke) {
  const started = Date.now();
  const out = await retrieve(query, mode, { gemini, meter });
  const bad = out.persona.filter((s) => modes.indexOf(s.mode) > modes.indexOf(mode));
  const ok = out.persona.length > 0 && bad.length === 0;
  if (!ok) failures.push(`${mode}: ${query}`);
  console.log(`\n[${mode}] ${query}  (${Date.now() - started} ms) ${ok ? 'PASS' : 'FAIL'}`);
  console.log(`  entities: ${out.entities.map((e) => `${e.alias}→${e.entityId}`).join(', ') || 'none'}`);
  console.log(`  persona ${JSON.stringify(count(out.persona))}:`);
  for (const s of out.persona)
    console.log(`    ${s.score.toFixed(3)} ${s.mode.padEnd(6)} ${s.citation.label} | ${s.section.slice(0, 50)}`);
  console.log(`  judge   ${JSON.stringify(count(out.judge))}:`);
  for (const s of out.judge)
    console.log(`    ${s.score.toFixed(3)} ${s.mode.padEnd(6)} ${s.citation.label} | ${s.section.slice(0, 50)}`);
}

// Citations: an Easy topic's evidence pack, plus the first Hard key in the Hard topics.
const topic = content.topics.easy[0];
const pack = await evidencePack(topic, 'easy', 'player');
const hardKey = content.topics.hard.flatMap((t) => t.evidence.hard?.player ?? [])[0];
const cited = [...pack.map((s) => s.citation), ...(hardKey ? await citations([hardKey], 'hard') : [])];
console.log(`\n[citations] ${topic.id} player pack (${pack.length}) + one Hard key:`);
for (const c of cited) {
  const valid = citationSchema.safeParse(c).success && /\S/.test(c.label);
  if (!valid) failures.push(`citation ${c.key}`);
  console.log(`  ${valid ? 'ok ' : 'BAD'} ${c.label} — ${c.url}`);
}

console.log(`\n[spend] ${meter.calls.length} calls, $${meter.total.toFixed(6)} (estimated, not recorded)`);
console.log(failures.length ? `FAIL: ${failures.join('; ')}` : 'P17a live check: PASS');
process.exitCode = failures.length ? 1 : 0;
