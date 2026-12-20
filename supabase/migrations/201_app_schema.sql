-- Apply as a single file with supabase db query --linked -f. No auth triggers.
begin;
set local lock_timeout = '5s';

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text check (handle ~ '^[a-zA-Z0-9_]{3,20}$'),
  badges jsonb not null default '[]' check (jsonb_typeof(badges) = 'array'),
  created_at timestamptz not null default now(),
  api_calls timestamptz[] not null default '{}'
);
create unique index if not exists profiles_handle_ci on public.profiles (lower(handle));

create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  mode text not null check (mode in ('easy','normal','hard')),
  stage text not null,
  status text not null default 'active',
  ego integer not null default 0,
  cards_held text[] not null default '{}' check (cardinality(cards_held) <= 4),
  seq integer not null default 0 check (seq >= 0),
  secrets jsonb not null default '{}',
  result text,
  best_line text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  stt_calls integer not null default 0,
  tts_calls integer not null default 0,
  turn_token uuid,
  turn_until timestamptz
);
create index if not exists runs_user_started on public.runs (user_id, started_at desc);

create table if not exists public.turns (
  run_id uuid references public.runs on delete cascade,
  seq integer check (seq >= 0),
  stage text not null,
  input_text text,
  verdict jsonb,
  deltas jsonb,
  response jsonb not null,
  usage jsonb,
  cost_usd numeric not null default 0 check (cost_usd >= 0),
  created_at timestamptz not null default now(),
  primary key (run_id, seq)
);

create table if not exists public.usage_daily (
  user_id uuid references public.profiles on delete cascade,
  day date default (now() at time zone 'UTC')::date,
  runs integer not null default 0,
  library_q integer not null default 0,
  stt_calls integer not null default 0,
  tts_calls integer not null default 0,
  primary key (user_id, day)
);

create table if not exists public.spend_daily (
  day date primary key default (now() at time zone 'UTC')::date,
  usd numeric not null default 0 check (usd >= 0)
);

create table if not exists public.library_queries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  question text not null,
  mode text not null check (mode in ('easy','normal','hard')),
  response jsonb not null,
  cost_usd numeric not null default 0 check (cost_usd >= 0),
  created_at timestamptz not null default now()
);
create index if not exists library_queries_user_created on public.library_queries (user_id, created_at desc);

create table if not exists public.boss_events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default false,
  topic_ids text[] not null default '{}',
  starts_at timestamptz not null
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Default deny: no policies and no Data API privileges for either client role.
do $$
declare
  t text;
begin
  foreach t in array array['profiles','runs','turns','usage_daily','spend_daily',
                            'library_queries','boss_events','events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- Serialize calls per user across function instances. Only keep the last minute.
create or replace function public.sn_api_call(p_user uuid, p_max integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  profile public.profiles;
  recent timestamptz[];
  instant timestamptz;
  usage public.usage_daily;
begin
  insert into public.profiles(user_id) values(p_user) on conflict do nothing;
  select * into strict profile from public.profiles where user_id = p_user for update;
  instant := clock_timestamp();
  recent := array(select ts from unnest(profile.api_calls) ts
                  where ts > instant - interval '1 minute');
  if cardinality(recent) >= p_max then return null; end if;
  update public.profiles set api_calls = array_append(recent, instant) where user_id = p_user;
  select * into usage from public.usage_daily
    where user_id = p_user and day = (instant at time zone 'UTC')::date;
  return jsonb_build_object('handle', profile.handle, 'badges', profile.badges,
    'runs', coalesce(usage.runs, 0), 'library', coalesce(usage.library_q, 0));
end $$;

-- Both daily and per-run counters change in the same transaction.
create or replace function public.sn_consume(p_user uuid, p_kind text, p_max integer, p_run uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
begin
  if p_kind in ('stt','tts') then
    update public.runs set stt_calls = stt_calls + (p_kind = 'stt')::int,
                           tts_calls = tts_calls + (p_kind = 'tts')::int
    where id = p_run and user_id = p_user and status = 'active'
      and (case p_kind when 'stt' then stt_calls else tts_calls end) < p_max;
    if not found then return false; end if;
  elsif p_kind not in ('runs','library') or p_kind is null then
    return false;
  end if;
  insert into public.usage_daily(user_id, day) values (p_user, today) on conflict do nothing;
  update public.usage_daily set runs = runs + (p_kind = 'runs')::int,
      library_q = library_q + (p_kind = 'library')::int,
      stt_calls = stt_calls + (p_kind = 'stt')::int,
      tts_calls = tts_calls + (p_kind = 'tts')::int
    where user_id = p_user and day = today
      and (p_kind <> 'runs' or runs < p_max)
      and (p_kind <> 'library' or library_q < p_max);
  return found;
end $$;

-- A token prevents a stale cleanup from releasing another request's lease.
-- Expire abandoned claims after the 300s function lifetime.
create or replace function public.sn_claim_turn(p_user uuid, p_run uuid, p_token uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.runs set turn_token = p_token, turn_until = clock_timestamp() + interval '5 minutes'
    where id = p_run and user_id = p_user and status = 'active'
      and (turn_until is null or turn_until <= clock_timestamp());
  return found;
end $$;

-- Zero is a read-only budget check. Positive amounts atomically charge against the cap.
create or replace function public.sn_spend(p_budget numeric, p_usd numeric)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
begin
  if p_usd = 0 then
    return coalesce((select usd from public.spend_daily where day = today), 0) < p_budget;
  end if;
  if p_usd < 0 or p_usd > p_budget then return false; end if;
  insert into public.spend_daily as s(day, usd) values(today, p_usd)
    on conflict(day) do update set usd = s.usd + excluded.usd
    where s.usd + excluded.usd <= p_budget;
  return found;
end $$;

revoke all on function public.sn_api_call(uuid,integer), public.sn_consume(uuid,text,integer,uuid),
  public.sn_claim_turn(uuid,uuid,uuid), public.sn_spend(numeric,numeric) from public, anon, authenticated;
grant execute on function public.sn_api_call(uuid,integer), public.sn_consume(uuid,text,integer,uuid),
  public.sn_claim_turn(uuid,uuid,uuid), public.sn_spend(numeric,numeric) to service_role;

notify pgrst, 'reload schema';
commit;
