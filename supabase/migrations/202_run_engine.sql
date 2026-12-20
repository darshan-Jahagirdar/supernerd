-- P16. Keep the score, turn journal and daily run allowance consistent across workers.
begin;
set local lock_timeout = '5s';

-- Logic and evidence can both award half points.
alter table public.runs alter column ego type numeric;

create or replace function public.sn_start_run(p_user uuid, p_max integer, p_run jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  remaining integer;
begin
  if not public.sn_consume(p_user,'runs',p_max,null) then return null; end if;
  insert into public.runs(id,user_id,mode,stage,ego,secrets)
    values((p_run->>'id')::uuid,p_user,p_run->>'mode',p_run->>'stage',
           (p_run->>'ego')::numeric,p_run->'secrets');
  select p_max-runs into strict remaining from public.usage_daily
    where user_id=p_user and day=(now() at time zone 'UTC')::date;
  return remaining;
end $$;

-- p_run.seq is the expected sequence BEFORE this operation. Inspection and
-- counters share the lease, but only a journalled turn consumes a sequence.
create or replace function public.sn_save_run(p_user uuid, p_token uuid, p_run jsonb, p_turn jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  rid uuid := (p_run->>'id')::uuid;
  expected integer := (p_run->>'seq')::integer;
  outcome text := p_run->>'result';
begin
  update public.runs set stage=p_run->>'stage', secrets=p_run->'secrets',
    ego=(p_run->>'ego')::numeric, cards_held=array(select jsonb_array_elements_text(p_run->'cards_held')),
    result=outcome, status=case when outcome is null then 'active' else 'finished' end,
    ended_at=case when outcome is not null then clock_timestamp() end,
    seq=expected+(p_turn is not null)::int
  where user_id=p_user and id=rid and status='active' and seq=expected
    and turn_token=p_token and turn_until>clock_timestamp();
  if not found then return false; end if;
  if p_turn is not null then
    insert into public.turns(run_id,seq,stage,input_text,verdict,deltas,response,usage,cost_usd)
      values(rid,expected,p_turn->>'stage',p_turn->>'input_text',p_turn->'verdict',
             p_turn->'deltas',p_turn->'response',p_turn->'usage',(p_turn->>'cost_usd')::numeric);
  end if;
  return true;
end $$;

revoke all on function public.sn_start_run(uuid,integer,jsonb), public.sn_save_run(uuid,uuid,jsonb,jsonb)
  from public, anon, authenticated;
grant execute on function public.sn_start_run(uuid,integer,jsonb), public.sn_save_run(uuid,uuid,jsonb,jsonb)
  to service_role;
notify pgrst, 'reload schema';
commit;
