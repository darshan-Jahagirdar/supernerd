import { z } from 'zod';
import { api } from './api.js';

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
