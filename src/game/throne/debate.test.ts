// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { throneStart, throneTurn } from '../../../shared/throne';
import { Flow } from '../flow';
import { debate } from './debate';

const literal = '<img src=x onerror=bad()>';
const citation = { key: 'source-key', label: literal, url: 'https://example.org/wiki' };
const line = (text: string) => ({ speaker: 'boss', text });
const start = throneStart.response.parse({
  runId: crypto.randomUUID(),
  runsLeft: 2,
  stage: 'hall',
  hint: 'A tell',
  lines: [line('First words')],
  cards: [1, 2, 3, 4].map((i) => ({
    id: `S${i}`,
    title: `Title ${i}`,
    text: literal,
    citations: [citation],
  })),
});

it.each(['counter', 'thrown_out'])(
  'plays typed turns through %s, keeping text, cards and seq on retry',
  async (stage) => {
    const main = document.createElement('main');
    document.body.append(main);
    const scene = {
      resize: vi.fn(),
      react: vi.fn(),
      write: vi.fn(),
      speak: vi.fn((_text: string, next: () => void) => next()),
    };
    const flow = new Flow();
    flow.boot(false);
    const end = stage === 'counter' ? 6 : 10;
    let retry = true;
    const turn = vi.fn(async ({ seq }: { seq: number }) => {
      if (seq === 1 && retry) {
        retry = false;
        throw new Error('lost response');
      }
      return throneTurn.response.parse({
        stage: seq === end ? stage : 'debate',
        seq,
        lines: seq === end ? [line('Last reply'), line('Dismiss')] : [line(literal)],
        bossState: { eyes: 'wide', crackLevel: 2, halo: 0.6 },
        reactions: ['burst'],
        citations: [citation, { ...citation, key: 'other' }, { ...citation, label: 'duplicate key' }],
      });
    });
    debate(main, flow, scene, { turn, start: async () => start }, start);
    await Promise.resolve();
    expect(scene.speak.mock.calls[0][0]).toBe('First words');
    expect(turn).toHaveBeenCalledWith(expect.objectContaining({ stage: 'hall', seq: 0 }));
    const input = main.querySelector('textarea') as HTMLTextAreaElement;
    const send = main.querySelector('.reply button') as HTMLButtonElement;
    const card = main.querySelector('.throne-hand button') as HTMLButtonElement;
    card.click();
    for (let i = 1; i <= end; i++) {
      expect(flow.state).toEqual({ stage: 'DEBATE', q: Math.ceil(i / 2), t: i % 2 ? 1 : 2 });
      input.value = literal;
      input.dispatchEvent(new Event('input'));
      expect(scene.write).toHaveBeenLastCalledWith(literal, true);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(send.disabled).toBe(true);
      send.click();
      await Promise.resolve();
      if (i === 1) {
        expect(send.textContent).toBe('Retry');
        expect(input.value).toBe(literal);
        expect(card.getAttribute('aria-pressed')).toBe('true');
        send.click();
        await Promise.resolve();
        expect(turn.mock.calls[1]).toEqual(turn.mock.calls[2]);
        expect(card.disabled).toBe(true);
      }
      expect(turn).toHaveBeenLastCalledWith({
        stage: 'debate',
        seq: i,
        runId: start.runId,
        input: { via: 'typed', text: literal },
        cardIds: i === 1 ? ['S1'] : [],
      });
    }
    expect(turn).toHaveBeenCalledTimes(end + 2);
    expect(scene.react).toHaveBeenCalledWith({ eyes: 'wide', crackLevel: 2, halo: 0.6 }, ['burst']);
    expect(main.querySelectorAll('article:not(.player) a')).toHaveLength(end + 1);
    expect(main.querySelector('img')).toBeNull();
    expect(main.querySelector('article.player p')?.textContent).toBe(literal);
    expect(main.querySelector('article a')?.getAttribute('href')).toBe(citation.url);
    expect(main.querySelector('textarea')).toBeNull();
    expect(main.querySelector('.verdict h2')?.textContent).toBe(
      stage === 'counter' ? 'Counter round coming' : 'Thrown out',
    );
    expect(flow.stage).toBe(stage.toUpperCase());
    main.remove();
  },
);
