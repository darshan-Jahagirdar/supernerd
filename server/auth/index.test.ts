import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GET } from '../../api/me.js';
import { POST } from '../../api/me/handle.js';

const upstream = vi.fn<typeof fetch>();
const id = crypto.randomUUID();
const user = { id, app_metadata: { provider: 'google' }, user_metadata: { name: 'Private' } };
const profile = { handle: null, badges: [], runs: 0, library: 0 };
const headers = { authorization: 'Bearer test-token', 'content-type': 'application/json' };
const get = () => GET(new Request('https://example.com/api/me', { headers }));
const post = (body: unknown) =>
  POST(
    new Request('https://example.com/api/me/handle', {
      headers,
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
function verified() {
  upstream.mockResolvedValueOnce(Response.json(user)).mockResolvedValueOnce(Response.json(profile));
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service');
  vi.stubGlobal('fetch', upstream);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  upstream.mockReset();
});

it('rejects missing, invalid and non-Google sessions before any service call', async () => {
  expect((await GET(new Request('https://example.com/api/me'))).status).toBe(401);
  upstream
    .mockResolvedValueOnce(Response.json({ message: 'invalid token' }, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ ...user, app_metadata: { provider: 'email' } }));
  expect((await get()).status).toBe(401);
  expect((await get()).status).toBe(401);
  expect(upstream).toHaveBeenCalledTimes(2);
  for (const [url, init] of upstream.mock.calls) {
    expect(String(url)).toBe('https://example.supabase.co/auth/v1/user');
    expect(new Headers(init?.headers).get('authorization')).toBe(headers.authorization);
  }
});

it('binds the profile to the verified identity and exposes only public fields', async () => {
  verified();
  const response = await get();
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual({ handle: null, badges: [], runsLeft: 7, libraryLeft: 10 });
  expect(JSON.parse(String(upstream.mock.calls[1][1]?.body))).toEqual({ p_user: id, p_max: 20 });
});

it('fails closed on rate denial and database errors', async () => {
  upstream
    .mockResolvedValueOnce(Response.json(user))
    .mockResolvedValueOnce(Response.json(null))
    .mockResolvedValueOnce(Response.json(user))
    .mockResolvedValueOnce(Response.json({ message: 'private' }, { status: 400 }));
  expect((await get()).status).toBe(429);
  const response = await get();
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain('private');
});

it('rejects malformed, profane and identity-injecting requests', async () => {
  const inputs = [
    { handle: 'aa' },
    { handle: 'a'.repeat(21) },
    { handle: '<svg>' },
    { handle: 'Sh_1T' },
    { handle: 'Alex', user_id: id },
  ];
  for (const input of inputs) {
    verified();
    expect((await post(input)).status).toBe(400);
  }
  expect(upstream).toHaveBeenCalledTimes(inputs.length * 2);
});

it('saves only the verified user’s handle and maps unique violations to conflict', async () => {
  const body = { handle: 'Player_1' };
  verified();
  upstream.mockResolvedValueOnce(Response.json(body));
  expect(await (await post(body)).json()).toEqual(body);
  const [url, options] = upstream.mock.calls[2];
  expect(new URL(String(url)).searchParams.get('user_id')).toBe(`eq.${id}`);
  expect(JSON.parse(String(options?.body))).toEqual(body);
  verified();
  upstream.mockResolvedValueOnce(Response.json({ code: '23505' }, { status: 409 }));
  expect((await post(body)).status).toBe(409);
});
