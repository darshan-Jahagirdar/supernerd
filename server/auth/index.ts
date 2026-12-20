import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { api, type Me } from '../../shared/api.js';
import { saveHandle } from '../db/accounts.js';
import { takeApiSlot } from '../limits/index.js';

async function verify(request: Request) {
  const bearer = /^Bearer ([^\s,]+)$/i.exec(request.headers.get('authorization') ?? '');
  if (!bearer) return null;
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing auth configuration');
  const { auth } = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  // Supabase Auth verifies the JWT. Never trust identities supplied in the request body.
  const {
    data: { user },
    error,
  } = await auth.getUser(bearer[1]);
  if (error && (!error.status || error.status >= 500)) throw error;
  if (error || !user || user.is_anonymous || user.app_metadata.provider !== 'google') return null;
  return z.uuid().parse(user.id);
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

type Handler = (request: Request, userId: string, me: Me, receivedAt: number) => Promise<Response>;
export function authenticated(handler: Handler) {
  return async (request: Request) => {
    try {
      const receivedAt = Date.now();
      const userId = await verify(request);
      if (!userId) return json({ error: 'unauthorized' }, 401);
      const me = await takeApiSlot(userId);
      if (!me) return json({ error: 'rate_limit' }, 429);
      return await handler(request, userId, me, receivedAt);
    } catch {
      return json({ error: 'unavailable' }, 503);
    }
  };
}

export const getMe = authenticated(async (request, _userId, me) => {
  const contract = api['GET /api/me'];
  if (!contract.request.safeParse(Object.fromEntries(new URL(request.url).searchParams)).success) {
    return json({ error: 'invalid_request' }, 400);
  }
  return json(contract.response.parse(me));
});

function blocked(handle: string) {
  const normalized = handle
    .toLowerCase()
    .replaceAll('_', '')
    .replace(/0/g, 'o')
    .replace(/[1]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't');
  return /fuck|sh[i1]t|bitch|asshole|cunt|nigg[ae]|faggot|dickhead|bastard|whore|slut|^ass$/.test(
    normalized,
  );
}

export const setHandle = authenticated(async (request, userId) => {
  const contract = api['POST /api/me/handle'];
  if (
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
  ) {
    return json({ error: 'expected_json' }, 415);
  }
  const input = contract.request.safeParse(await request.json().catch(() => null));
  if (!input.success || blocked(input.data.handle)) return json({ error: 'invalid_handle' }, 400);
  const saved = await saveHandle(userId, input.data.handle);
  if (!saved) return json({ error: 'handle_taken' }, 409);
  return json(contract.response.parse(saved));
});
