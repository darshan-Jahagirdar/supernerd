-- Exercise P16 as service_role with transient users. Leave no fixtures behind.
begin;
set local plpgsql.check_asserts = on;
do $$
declare
  u uuid := gen_random_uuid();
  r uuid := gen_random_uuid();
  token uuid := gen_random_uuid();
  state jsonb := jsonb_build_object('id',r,'mode','easy','stage','lauda','ego',100,
                                    'secrets','{}'::jsonb,'seq',0,'cards_held','[]'::jsonb);
  turn_data jsonb := '{"stage":"lauda","input_text":"3","response":{"seq":0},"cost_usd":0}';
  f regprocedure;
begin
  foreach f in array array['public.sn_start_run(uuid,integer,jsonb)'::regprocedure,
                            'public.sn_save_run(uuid,uuid,jsonb,jsonb)'::regprocedure] loop
    assert not has_function_privilege('anon',f,'execute');
    assert not has_function_privilege('authenticated',f,'execute');
    assert has_function_privilege('service_role',f,'execute');
  end loop;
  insert into auth.users(id) values(u);
  set local role service_role;
  perform public.sn_api_call(u,20);
  assert public.sn_start_run(u,2,state)=1;
  begin
    perform public.sn_start_run(u,2,state);
    raise exception 'expected duplicate run';
  exception when unique_violation then null; end;
  assert public.sn_start_run(u,2,state||jsonb_build_object('id',gen_random_uuid()))=0;
  assert public.sn_start_run(u,2,state) is null;
  assert public.sn_claim_turn(u,r,token);
  state := state || '{"ego":99.5,"stage":"tersa"}'::jsonb;
  assert not public.sn_save_run(gen_random_uuid(),token,state,turn_data);
  assert not public.sn_save_run(u,gen_random_uuid(),state,turn_data);
  begin
    perform public.sn_save_run(u,token,state,turn_data-'response');
    raise exception 'expected invalid journal';
  exception when not_null_violation then null; end;
  assert (select ego=100 and seq=0 from public.runs where id=r);
  assert public.sn_save_run(u,token,state,turn_data);
  assert not public.sn_save_run(u,token,state,turn_data);
  assert (select ego=99.5 and seq=1 from public.runs where id=r);
  assert (select count(*)=1 from public.turns where run_id=r and response='{"seq":0}');
  assert public.sn_save_run(u,token,state||'{"seq":1,"cards_held":["S1"]}'::jsonb,null);
  assert (select seq=1 and cards_held=array['S1'] from public.runs where id=r);
  assert public.sn_save_run(u,token,state||'{"seq":1,"result":"win"}'::jsonb,null);
  assert (select status='finished' and ended_at is not null from public.runs where id=r);
end $$;
rollback;
