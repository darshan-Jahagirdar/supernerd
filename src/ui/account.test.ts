// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { auth } from '../auth';
import { mountAccount } from './account';

vi.mock('../auth', () => ({
  auth: {
    onAuthStateChange: vi.fn(),
    signInWithOAuth: vi.fn().mockResolvedValue({ error: null }),
    getSession: vi.fn(),
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.replaceChildren();
});

function mount(signedIn: boolean) {
  const doc = new DOMParser().parseFromString(
    readFileSync('index.html', 'utf8').split('<main>')[1].split('</main>')[0],
    'text/html',
  );
  const root = doc.querySelector('#account');
  if (!root) throw new Error('Missing account UI');
  document.body.append(root);
  vi.mocked(auth.getSession).mockResolvedValue({
    data: { session: signedIn ? { access_token: 'test' } : null },
    error: null,
  } as Awaited<ReturnType<typeof auth.getSession>>);
  mountAccount();
  vi.mocked(auth.onAuthStateChange).mock.calls[0][0]('INITIAL_SESSION', null);
  return root;
}

it('sends OAuth back to exactly the initiating origin', async () => {
  const root = mount(false);
  const button = root.querySelector<HTMLButtonElement>('#google');
  await vi.waitFor(() => expect(button?.hidden).toBe(false));
  button?.click();
  expect(auth.signInWithOAuth).toHaveBeenCalledWith({
    provider: 'google',
    options: { redirectTo: `${location.origin}/` },
  });
});

it('loads caps, recovers from conflict and shows the saved handle as text', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ handle: null, runsLeft: 2, libraryLeft: 9, badges: [] }))
    .mockResolvedValueOnce(Response.json({}, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ handle: 'Nova_2' }));
  vi.stubGlobal('fetch', fetch);
  const root = mount(true);
  const form = root.querySelector('form');
  const input = root.querySelector('input');
  if (!form || !input) throw new Error('Missing form');
  await vi.waitFor(() => expect(form.hidden).toBe(false));
  expect(fetch).toHaveBeenCalledWith('/api/me', { headers: { Authorization: 'Bearer test' } });
  input.value = 'Nova';
  form.requestSubmit();
  await vi.waitFor(() =>
    expect(root.querySelector('#account-error')?.textContent).toContain('taken'),
  );
  input.value = 'Nova_2';
  form.requestSubmit();
  await vi.waitFor(() => expect(form.hidden).toBe(true));
  expect(root.querySelector('h2')?.textContent).toBe('Nova_2');
  expect(root.querySelector('#account-note')?.textContent).toContain('2 runs left · 9 library');
});
