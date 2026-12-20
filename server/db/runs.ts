import { z } from 'zod';
import { citationSchema } from '../../shared/api.js';
import { modes, modeSchema, type Mode } from '../../shared/content-schema.js';
import type { Run, Journal } from '../run/state.js';
import { createServiceClient } from './service.js';

export async function recentTopics(user: string) {
  const { data, error } = await createServiceClient()
    .from('runs')
    .select('secrets->topics')
    .eq('user_id', user)
    .order('started_at', { ascending: false })
    .limit(2);
  if (error) throw error;
  return data.flatMap((row) => z.array(z.string()).nullable().parse(row.topics) ?? []);
}
export async function startRun(user: string, run: Run, max: number) {
  const { data, error } = await createServiceClient().rpc('sn_start_run', {
    p_user: user,
    p_max: max,
    p_run: run,
  });
  if (error) throw error;
  return z.int().nonnegative().nullable().parse(data);
}
export async function loadRun(user: string, id: string) {
  const { data, error } = await createServiceClient()
    .from('runs')
    .select('id,mode,stage,seq,ego,cards_held,secrets,result')
    .eq('id', id)
    .eq('user_id', user)
    .single<Run>();
  if (error) throw error;
  return data;
}
export async function saveRun(user: string, token: string, run: Run, turn: Journal | null) {
  const { data, error } = await createServiceClient().rpc('sn_save_run', {
    p_user: user,
    p_token: token,
    p_run: run,
    p_turn: turn,
  });
  if (error) throw error;
  return z.boolean().parse(data);
}
export async function replay(user: string, id: string, seq: number): Promise<unknown> {
  const { data, error } = await createServiceClient()
    .from('turns')
    .select('response,runs!inner(user_id)')
    .eq('runs.user_id', user)
    .eq('run_id', id)
    .eq('seq', seq)
    .maybeSingle();
  if (error) throw error;
  return data?.response ?? null;
}

export async function citations(keys: string[], mode: Mode) {
  if (!keys.length) return [];
  const { data, error } = await createServiceClient()
    .from('chunks')
    .select('key,mode_min,sources!inner(label,url)')
    .in('key', keys);
  if (error) throw error;
  const rows = z
    .array(
      z.object({
        key: z.string(),
        mode_min: modeSchema,
        sources: citationSchema.omit({ key: true }),
      }),
    )
    .parse(data);
  return keys.map((key) => {
    const row = rows.find((r) => r.key === key && modes.indexOf(r.mode_min) <= modes.indexOf(mode));
    if (!row) throw new Error('Unavailable evidence');
    return citationSchema.parse({ key, ...row.sources });
  });
}
