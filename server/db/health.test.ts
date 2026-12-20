import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '../../api/health.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function mockDatabase() {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'fake-service-key');
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

it('checks PostgREST with the service key and returns only health flags', async () => {
  const fetch = mockDatabase();
  fetch.mockResolvedValue(Response.json({ paths: { '/private': {} } }));
  const response = await GET();
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe('https://example.supabase.co/rest/v1/');
  expect(new Headers(options?.headers).get('apikey')).toBe('fake-service-key');
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual({ ok: true, db: true });
});

it('fails closed without service configuration', async () => {
  const fetch = mockDatabase();
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
  const response = await GET();
  expect(fetch).not.toHaveBeenCalled();
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ ok: false, db: false });
});

it('does not leak database errors or accept an invalid response', async () => {
  const fetch = mockDatabase();
  fetch.mockResolvedValueOnce(Response.json({ message: 'private' }, { status: 401 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockRejectedValueOnce(new Error('connection failed'));
  for (let i = 0; i < 3; i++) {
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, db: false });
  }
});
