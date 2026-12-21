import { api } from '../../../shared/api';
import type { Mode } from '../../../shared/content-schema';
import type { Souvenir } from './displays';

const inspect = api['POST /api/run/inspect'];
type Reply = ReturnType<typeof inspect.response.parse>;
export type Card = NonNullable<Reply['card']>;
export type Inspect = (item: Souvenir, preview: boolean, dropCardId?: string) => Promise<Reply>;

export function runInspect(runId: string): Inspect {
  return async (item, preview, dropCardId) => {
    const body = inspect.request.parse({ runId, souvenirId: item.id, preview, dropCardId });
    const { auth } = await import('../../auth');
    const { data } = await auth.getSession();
    if (!data.session) throw new Error('Sign in to inspect');
    const response = await fetch('/api/run/inspect', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Inspection failed');
    return inspect.response.parse(await response.json());
  };
}

// The dev walk has no server run by default. Never fabricate database sources.
export function localInspect(mode: Mode): Inspect {
  return async (item) => {
    if (item.sealed) {
      const { default: lines } = await import('../../../content/lines.json');
      const line = lines.find((l) => l.id === item.line);
      if (!line) throw new Error('Missing relic line');
      return inspect.response.parse({ line: { speaker: line.speaker, text: line.text } });
    }
    const card = item.cards?.[mode];
    return {
      line: { speaker: 'system', text: item.blurb },
      card: card && { id: item.id, title: item.name, text: card.text, citations: [] },
    };
  };
}
