-- Account deletion, AI limits shared by every server, and an error log.
-- The tables are in the private schema, which the API does not expose: these
-- functions are the only way in.
create schema if not exists private;
revoke all on schema private from public, anon;

-- ---------------------------------------------------------------------------
-- Deleting your own account. Every table of the app removes its rows with the
-- user (on delete cascade).
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '28000';
  end if;
  -- An account with two-factor authentication needs its code first.
  if not private.second_factor_ok() then
    raise exception 'Enter your two-factor code first' using errcode = '42501';
  end if;

  delete from auth.users where id = me;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- AI limits. Every server counts in the same place.
-- ---------------------------------------------------------------------------
create table if not exists private.ai_calls (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  at timestamptz not null default now()
);
create index if not exists ai_calls_user_kind_at on private.ai_calls (user_id, kind, at);

-- Records one AI call. Returns 0, or the seconds to wait when a limit is
-- reached (then nothing is recorded).
create or replace function public.use_ai(kind text, per_minute integer, per_day integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  minute_count integer;
  day_count integer;
  oldest timestamptz;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '28000';
  end if;
  if kind !~ '^[a-z-]{1,30}$' or per_minute not between 1 and 100 or per_day not between 1 and 1000 then
    raise exception 'Invalid limit' using errcode = '22023';
  end if;

  -- One call at a time per person, so two at once cannot both slip through.
  perform pg_advisory_xact_lock(hashtextextended(me::text || kind, 0));
  delete from private.ai_calls c where c.user_id = me and c.at < now() - interval '1 day';

  select count(*) filter (where c.at > now() - interval '1 minute'), count(*)
    into minute_count, day_count
    from private.ai_calls c
    where c.user_id = me and c.kind = use_ai.kind;

  if minute_count >= per_minute then
    select min(c.at) into oldest from private.ai_calls c
      where c.user_id = me and c.kind = use_ai.kind and c.at > now() - interval '1 minute';
    return greatest(1, ceil(extract(epoch from oldest + interval '1 minute' - now())))::integer;
  end if;
  if day_count >= per_day then
    select min(c.at) into oldest from private.ai_calls c
      where c.user_id = me and c.kind = use_ai.kind;
    return greatest(1, ceil(extract(epoch from oldest + interval '1 day' - now())))::integer;
  end if;

  insert into private.ai_calls (user_id, kind) values (me, use_ai.kind);
  return 0;
end;
$$;

revoke execute on function public.use_ai(text, integer, integer) from public, anon;
grant execute on function public.use_ai(text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Error log. Read it in the Table Editor (schema "private").
-- ---------------------------------------------------------------------------
create table if not exists private.error_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  source text not null,
  message text not null,
  stack text,
  url text,
  user_agent text,
  fingerprint text not null,
  emailed boolean not null default false
);
create index if not exists error_reports_created on private.error_reports (created_at desc);
create index if not exists error_reports_fingerprint on private.error_reports (fingerprint, created_at desc);

-- Saves an error. Returns whether it should be emailed: the first time in an
-- hour for the same error, and at most 50 emails a day.
create or replace function public.report_error(
  source text,
  message text,
  stack text default null,
  url text default null,
  user_agent text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  print text := md5(left(coalesce(source, ''), 40) || left(coalesce(message, ''), 300));
  send boolean;
begin
  -- Anyone can report, so a flood is cut off.
  if (select count(*) from private.error_reports e where e.created_at > now() - interval '1 minute') >= 60 then
    return false;
  end if;

  send := not exists (
      select 1 from private.error_reports e
      where e.fingerprint = print and e.emailed and e.created_at > now() - interval '1 hour'
    )
    and (select count(*) from private.error_reports e
         where e.emailed and e.created_at > now() - interval '1 day') < 50;

  insert into private.error_reports (user_id, source, message, stack, url, user_agent, fingerprint, emailed)
  values (
    auth.uid(),
    left(coalesce(nullif(trim(source), ''), 'unknown'), 40),
    left(coalesce(nullif(trim(message), ''), 'No message'), 1000),
    left(stack, 4000),
    left(url, 500),
    left(user_agent, 300),
    print,
    send
  );

  -- Errors are kept for 90 days.
  delete from private.error_reports e where e.created_at < now() - interval '90 days';
  return send;
end;
$$;

revoke execute on function public.report_error(text, text, text, text, text) from public;
grant execute on function public.report_error(text, text, text, text, text) to anon, authenticated;
