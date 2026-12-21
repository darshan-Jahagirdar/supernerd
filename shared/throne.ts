import { z } from 'zod';
import { api, type Citation } from './api.js';

const start = api['POST /api/run/start'];
export const throneStart = {
  request: start.request.extend({ mode: z.literal('easy') }),
  response: start.response.extend({
    stage: z.literal('hall'),
    hint: z.string().min(1),
    cards: z.array(api['POST /api/run/inspect'].response.shape.card.unwrap()).length(4),
  }),
};
export const throneTurn = api['POST /api/run/turn'];

// Several chunks can cite the same page. Keep the first link per key and label
// in each displayed list, without collapsing evidence in the model prompts.
export function distinctCitations(items: Citation[]) {
  const keys = new Set<string>();
  const labels = new Set<string>();
  return items.filter(({ key, label }) => {
    const name = label.trim().toLowerCase();
    if (keys.has(key) || labels.has(name)) return false;
    keys.add(key);
    labels.add(name);
    return true;
  });
}
