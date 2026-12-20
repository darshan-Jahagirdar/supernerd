-- P17a. Safe on the shared project: every change rolls back.
-- The kill switch trips once recorded spend reaches a tiny budget.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  today date := (now() at time zone 'UTC')::date;
  t0 numeric := coalesce((select usd from public.spend_daily where day = today), 0);
  tiny numeric := t0 + 0.00001;
begin
  set local role service_role;
  assert public.sn_spend(tiny, 0), 'open under a tiny budget';
  assert public.sn_record_spend(0.000004) = t0 + 0.000004;
  assert public.sn_spend(tiny, 0), 'still open below the budget';
  -- One call that crosses the budget is still recorded in full.
  assert public.sn_record_spend(0.00002) = t0 + 0.000024;
  assert not public.sn_spend(tiny, 0), 'kill switch trips';
  assert public.sn_spend(t0 + 1, 0), 'a larger budget stays open';
  begin
    perform public.sn_record_spend(-1);
    raise exception 'negative accepted';
  exception when raise_exception then
    if sqlerrm = 'negative accepted' then raise; end if;
  end;
end $$;
select 'spend record and kill switch pass' as checks;

rollback;
