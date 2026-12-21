// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { Flow } from '../flow';
import { throne } from './index';
import { client } from './client';

vi.mock('../../auth', () => ({ auth: { getSession: async () => ({ data: { session: {} } }) } }));
const scene = vi.hoisted(() => ({ load: () => new Promise<never>(() => {}) }));
vi.mock('./scene', () => ({ throneScene: () => scene.load() }));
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

it('reports a failed 3D view right away and keeps the debate playable', async () => {
  const error = new Error('EvalError: blocked by CSP');
  scene.load = () => Promise.reject(error);
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  let begin: (value: Awaited<ReturnType<typeof client.start>>) => void = () => {};
  vi.mocked(client.start).mockImplementationOnce(
    () => new Promise((resolve) => { begin = resolve; }),
  );
  const main = document.createElement('main');
  const canvas = document.createElement('canvas');
  const status = document.createElement('p');
  status.id = 'status';
  main.append(canvas, status);
  document.body.append(main);
  const flow = new Flow();
  flow.boot(false);
  const pending = throne(canvas, flow, new URLSearchParams());
  await vi.waitFor(() => expect(logged).toHaveBeenCalledWith(expect.any(String), error));
  // Before the debate starts, let alone the first argument.
  expect(status.textContent).toBe('The 3D view is unavailable. You can still debate.');
  begin({
    runId: 'test', runsLeft: 6, stage: 'hall', hint: 'Listen', cards: [],
    lines: [{ speaker: 'boss', text: 'Welcome' }],
  });
  await pending;
  expect(status.textContent).toBe('The 3D view is unavailable. You can still debate.');
  expect(main.querySelector('textarea')?.disabled).toBe(false);
  logged.mockRestore();
  main.remove();
});
