import { expect, it, vi } from 'vitest';

it('exports only the Supabase auth client and uses the public settings', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-test-key');
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
    Response.json({ id: 'test-user' }),
  );
  vi.stubGlobal('fetch', fetch);
  try {
    const client = await import('./auth');
    expect(Object.keys(client)).toEqual(['auth']);
    await client.auth.getUser('test-token');
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('https://example.supabase.co/auth/v1/user');
    expect(new Headers(options?.headers).get('apikey')).toBe('public-test-key');
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
