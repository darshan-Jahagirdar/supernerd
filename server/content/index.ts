import { contentSchema } from '../../shared/content-schema.js';
import config from '../../content/config.json' with { type: 'json' };
import boss from '../../content/boss.json' with { type: 'json' };
import gatekeepers from '../../content/gatekeepers.json' with { type: 'json' };
import biases from '../../content/biases.json' with { type: 'json' };
import easy from '../../content/topics/easy.json' with { type: 'json' };
import normal from '../../content/topics/normal.json' with { type: 'json' };
import hard from '../../content/topics/hard.json' with { type: 'json' };
import lauda from '../../content/challenges/lauda.json' with { type: 'json' };
import tersa from '../../content/challenges/tersa.json' with { type: 'json' };
import candela from '../../content/challenges/candela.json' with { type: 'json' };
import souvenirs from '../../content/souvenirs.json' with { type: 'json' };
import counters from '../../content/counters.json' with { type: 'json' };
import voices from '../../content/voices.json' with { type: 'json' };
import lines from '../../content/lines.json' with { type: 'json' };

export const content = contentSchema.parse({
  config,
  boss,
  gatekeepers,
  biases,
  topics: { easy, normal, hard },
  challenges: { lauda, tersa, candela },
  souvenirs,
  counters,
  voices,
  lines,
});
export function line(id: string) {
  const found = content.lines.find((l) => l.id === id);
  if (!found) throw new Error(`Unknown line ${id}`);
  return { speaker: found.speaker, text: found.text };
}
