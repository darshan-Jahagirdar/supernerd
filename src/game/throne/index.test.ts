// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { Flow } from '../flow';
import { throne } from './index';
import { client } from './client';

vi.mock('../../auth', () => ({ auth: { getSession: async () => ({ data: { session: {} } }) } }));
vi.mock('./scene', () => ({ throneScene: () => new Promise(() => {}) }));
vi.mock('./client', () => ({
  client: {
    start: vi.fn(async () => ({
      runId: 'test', lines: [{ text: 'Welcome' }], cards: [], hint: 'Listen',
    })),
    turn: vi.fn(async () => ({
      stage: 'debate', seq: 0, lines: [{ text: 'First question' }], citations: [],
    })),
  },
}));

it('accepts arguments even while the 3D view is still loading', async () => {
  const main = document.createElement('main');
  const canvas = document.createElement('canvas');
  const status = document.createElement('p');
  status.id = 'status';
  main.append(canvas, status);
  document.body.append(main);
  const flow = new Flow();
  flow.boot(false);
  const resize = await throne(canvas, flow, new URLSearchParams());
  resize();
  expect(client.start).toHaveBeenCalledTimes(1);
  expect(main.textContent).toContain('First question');
  expect(main.querySelector('textarea')?.disabled).toBe(false);
  main.remove();
});
