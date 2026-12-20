-- P17a. Record the actual cost of every model call (A7.4).
-- sn_spend refuses a charge that would cross the budget and stores nothing, so the
-- spend that has already happened could go uncounted and the kill switch would never
-- trip. sn_record_spend always adds the cost and returns the day's new total.
-- sn_spend(budget, 0) stays the read-only kill switch check (total < budget).
begin;
set local lock_timeout = '5s';

create or replace function public.sn_record_spend(p_usd numeric)
returns numeric language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
  total numeric;
begin
  if p_usd is null or p_usd < 0 or p_usd > 100 then
    raise exception 'sn_record_spend: invalid amount';
  end if;
  insert into public.spend_daily as s(day, usd) values(today, p_usd)
    on conflict(day) do update set usd = s.usd + excluded.usd
    returning s.usd into total;
  return total;
end $$;

revoke all on function public.sn_record_spend(numeric) from public, anon, authenticated;
grant execute on function public.sn_record_spend(numeric) to service_role;

commit;
