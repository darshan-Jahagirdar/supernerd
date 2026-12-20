import { createServiceClient } from './service.js';

export async function callLimit(
  name: 'sn_api_call' | 'sn_consume' | 'sn_claim_turn' | 'sn_spend' | 'sn_record_spend',
  args: Record<string, unknown>,
): Promise<unknown> {
  const { data, error } = await createServiceClient().rpc(name, args);
  if (error) throw error;
  return data;
}

export async function releaseTurn(userId: string, runId: string, token: string) {
  const { error } = await createServiceClient()
    .from('runs')
    .update({ turn_token: null, turn_until: null })
    .eq('id', runId)
    .eq('user_id', userId)
    .eq('turn_token', token);
  if (error) throw error;
}

export async function saveHandle(userId: string, handle: string) {
  const { data, error } = await createServiceClient()
    .from('profiles')
    .update({ handle })
    .eq('user_id', userId)
    .select('handle')
    .single();
  if (error?.code === '23505') return null;
  if (error) throw error;
  return data;
}
