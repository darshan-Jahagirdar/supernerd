-- Run against an isolated test project after 201. All fixtures roll back.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  r uuid;
  i int;
begin
  insert into auth.users(id) values(a),(b);
  set local role service_role;
  assert public.sn_api_call(a,20)->>'runs' = '0';
  perform public.sn_api_call(b,20);
  update public.profiles set handle = 'P15_Test' where user_id = a;
  begin
    update public.profiles set handle = 'p15_TEST' where user_id = b;
    raise exception 'duplicate';
  exception when unique_violation then null; end;
  for i in 1..3 loop
    assert public.sn_consume(a,'runs',3,null);
  end loop;
  assert not public.sn_consume(a,'runs',3,null);
  for i in 1..10 loop
    assert public.sn_consume(a,'library',10,null);
  end loop;
  assert not public.sn_consume(a,'library',10,null);
  assert public.sn_api_call(a,20) = '{"handle":"P15_Test","badges":[],"runs":3,"library":10}'::jsonb;
  for i in 3..20 loop
    assert public.sn_api_call(a,20) is not null;
  end loop;
  assert public.sn_api_call(a,20) is null;
  update public.profiles set api_calls = array[now() - interval '61 seconds'] where user_id=a;
  update public.usage_daily set day=day-1 where user_id=a;
  assert public.sn_api_call(a,20)->>'runs' = '0';
  insert into public.runs(user_id, mode, stage) values(a,'easy','gate') returning id into r;
  assert not public.sn_consume(b,'tts',30,r);
  for i in 1..30 loop
    assert public.sn_consume(a,'tts',30,r);
    assert public.sn_consume(a,'stt',15,r) = (i <= 15);
  end loop;
  assert not public.sn_consume(a,'tts',30,r);
  assert not public.sn_claim_turn(b,r,gen_random_uuid());
  assert public.sn_claim_turn(a,r,gen_random_uuid());
  assert not public.sn_claim_turn(a,r,gen_random_uuid());
  assert not exists (select from public.spend_daily where day = (now() at time zone 'UTC')::date);
  assert public.sn_spend(1,0);
  assert public.sn_spend(1,0.9);
  assert not public.sn_spend(1,0.11);
  assert public.sn_spend(1,0.1);
  assert not public.sn_spend(1,0);
end $$;
select 'limits and uniqueness pass' as checks;

rollback;
