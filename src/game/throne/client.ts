import { throneStart, throneTurn } from '../../../shared/throne';
import { auth } from '../../auth';

export class PlayError extends Error {
  override name = 'PlayError';
}

const errors: Record<string, string> = {
  unauthorized: 'Sign in again to continue.',
  budget: 'The God of Comics is resting. Come back tomorrow.',
  run_limit: 'You’ve used today’s three runs. Come back tomorrow.',
  rate_limit: 'Too many requests. Wait a minute and try again.',
  gemini_required: 'This playtest needs Gemini on the development server.',
  run_unavailable: 'Your last turn may still be processing. Wait a moment, then retry.',
};

async function post(action: 'start' | 'turn', body: unknown) {
  const { data } = await auth.getSession();
  if (!data.session) throw new PlayError(errors.unauthorized);
  const response = await fetch(`/api/dev/throne/${action}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(150_000),
  });
  const value = await response.json();
  if (!response.ok)
    throw new PlayError(errors[value.error] ?? 'The throne is unreachable. Try again.');
  return value;
}

export const client = {
  async start() {
    return throneStart.response.parse(
      await post('start', throneStart.request.parse({ mode: 'easy' })),
    );
  },
  async turn(input: ReturnType<typeof throneTurn.request.parse>) {
    const reply = throneTurn.response.parse(await post('turn', throneTurn.request.parse(input)));
    if (reply.seq !== input.seq || !['debate', 'counter', 'thrown_out'].includes(reply.stage))
      throw new PlayError('The turn could not be verified.');
    return reply;
  },
};
