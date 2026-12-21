// Registered by Vite's local development server only. No Vercel entry point.
import { throneStart } from '../../shared/throne.js';
import { provider } from '../ai/index.js';
import { json } from '../auth/index.js';
import { content, line } from '../content/index.js';
import { recentTopics, startRun } from '../db/runs.js';
import { checkSpend } from '../limits/index.js';
import { inspect } from '../run/cards.js';
import { begin, candelaHint } from '../run/engine.js';
import { route, turnRoute } from '../run/index.js';
import { RunError } from '../run/state.js';

const start = route(throneStart.request, async (user, { mode }) => {
  if (!(await checkSpend())) return json({ error: 'budget', line: line('boss-resting-01') }, 503);
  const easy = content.topics.easy.filter((t) => /^E[1-7]$/.test(t.id));
  const { run } = begin(mode, await recentTopics(user), {
    ...content,
    topics: { ...content.topics, easy },
  });
  run.stage = 'hall';
  const hand = ['S1', 'S2', 'S3', 'S4'];
  run.secrets.throne = { hand, usd: 0 };
  // Resolve the evidence before consuming a daily run.
  const cards = await Promise.all(
    hand.map(async (souvenirId) => {
      const offer = await inspect(run, { runId: run.id, souvenirId, preview: true });
      if (!offer.card) throw new Error('Missing Easy card');
      return offer.card;
    }),
  );
  const runsLeft = await startRun(user, run, content.config.caps.runs);
  if (runsLeft === null) throw new RunError('run_limit', 429);
  return json(
    throneStart.response.parse({
      runId: run.id,
      stage: run.stage,
      hint: candelaHint(run),
      lines: [line('boss-first-words')],
      runsLeft,
      cards,
    }),
  );
});

function local(handler: typeof start) {
  return async (request: Request) => {
    if (process.env.NODE_ENV !== 'development' || process.env.VERCEL)
      return json({ error: 'unavailable' }, 404);
    if (provider() !== 'gemini' || !process.env.GEMINI_API_KEY)
      return json({ error: 'gemini_required' }, 503);
    return handler(request);
  };
}

export const startThrone = local(start);
export const turnThrone = local(turnRoute(true));
