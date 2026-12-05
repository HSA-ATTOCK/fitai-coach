-- Reminders as phone notifications.
--
-- Every 15 minutes pg_cron asks the website to send what is due. The website
-- gets the due reminders from public.take_due_reminders, which needs the shared
-- secret kept in Vault as 'reminder_secret'. Without that secret nothing runs.
--
-- Each reminder is sent at most once per slot and day, and only when it still
-- matters: no water reminder after enough water, no workout reminder after a
-- workout, and so on.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create or replace function private.valid_time_zone(tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz);
$$;

create table if not exists public.reminder_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  enabled boolean not null default true,
  time_zone text not null default 'UTC' check (private.valid_time_zone(time_zone)),
  workout boolean not null default true,
  workout_time time not null default '18:00',
  -- ISO days: 1 is Monday, 7 is Sunday.
  workout_days smallint[] not null default '{1,3,5}'
    check (workout_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  water boolean not null default true,
  meals boolean not null default true,
  weigh_in boolean not null default true,
  weigh_in_day smallint not null default 1 check (weigh_in_day between 1 and 7),
  checkin boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);

do $$
declare
  table_name text;
begin
  foreach table_name in array array['reminder_settings', 'push_subscriptions']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists "Own rows" on public.%I', table_name);
    execute format(
      'create policy "Own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)',
      table_name
    );
    execute format('drop policy if exists "Second factor when enabled" on public.%I', table_name);
    execute format(
      'create policy "Second factor when enabled" on public.%I
         as restrictive for all to authenticated
         using ((select private.second_factor_ok()))
         with check ((select private.second_factor_ok()))',
      table_name
    );
    execute format('revoke all on public.%I from anon', table_name);
  end loop;
end $$;

-- A phone belongs to whoever turned reminders on there last.
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not private.second_factor_ok() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> me;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (me, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;

  -- At most 10 phones and browsers per person.
  delete from public.push_subscriptions
  where user_id = me
    and id not in (
      select id from public.push_subscriptions where user_id = me order by created_at desc limit 10
    );
end;
$$;
revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

create table if not exists private.reminder_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  local_day date not null,
  slot time not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, local_day, slot)
);

create or replace function private.reminder_secret_ok(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_secret and length(p_secret) >= 32
     from vault.decrypted_secrets where name = 'reminder_secret' limit 1),
    false
  );
$$;
revoke all on function private.reminder_secret_ok(text) from public, anon, authenticated;

-- The reminders due now. Each is claimed as it is returned, so it is sent once.
create or replace function public.take_due_reminders(p_secret text)
returns table (endpoint text, p256dh text, auth text, kind text, title text, body text, url text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not private.reminder_secret_ok(p_secret) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  delete from private.reminder_log where sent_at < now() - interval '14 days';

  return query
  with people as (
    select
      s.*,
      now() at time zone s.time_zone as local_now,
      coalesce(p.daily_water_ml, 2500) as water_goal
    from public.reminder_settings s
    left join public.profiles p on p.id = s.user_id
    where s.enabled
      and exists (select 1 from public.push_subscriptions x where x.user_id = s.user_id)
  ),
  ctx as (
    select
      pe.*,
      pe.local_now::date as today,
      extract(isodow from pe.local_now)::int as dow,
      (pe.local_now::date)::timestamp at time zone pe.time_zone as day_start
    from people pe
  ),
  candidates as (
    select c.user_id, 'workout'::text as kind, c.today, c.workout_time as slot,
           'Time for your workout'::text as title,
           'Even 15 minutes counts. Your workouts are ready in FitAI.'::text as body,
           '/exercise'::text as url, c.local_now
    from ctx c
    where c.workout and c.dow = any (c.workout_days)
      and not exists (select 1 from public.activities a where a.user_id = c.user_id and a.logged_at >= c.day_start)

    union all
    select c.user_id, 'water', c.today, w.slot,
           'Time for some water',
           format('%s of %s ml so far today. A glass now helps.', coalesce(d.ml, 0), c.water_goal),
           '/dashboard', c.local_now
    from ctx c
    cross join (values (time '11:00', 0.25), (time '15:00', 0.5), (time '19:00', 0.75)) as w (slot, share)
    cross join lateral (
      select sum(l.amount_ml)::int as ml from public.water_logs l
      where l.user_id = c.user_id and l.logged_at >= c.day_start
    ) d
    where c.water and coalesce(d.ml, 0) < c.water_goal * w.share

    union all
    select c.user_id, 'meals', c.today, m.slot, m.title, m.body, '/food-history', c.local_now
    from ctx c
    cross join (values
      (time '14:00', 1, 'What did you eat today?', 'Log it in seconds with a photo or a barcode.'),
      (time '21:00', 2, 'Log the rest of today', 'Logging every meal keeps your numbers right.')
    ) as m (slot, wanted, title, body)
    cross join lateral (
      select count(*) as n from public.meals ml where ml.user_id = c.user_id and ml.logged_at >= c.day_start
    ) e
    where c.meals and e.n < m.wanted

    union all
    select c.user_id, 'weigh-in', c.today, time '08:00',
           'Weekly weigh-in',
           'Weigh yourself before breakfast for the truest number.',
           '/progress', c.local_now
    from ctx c
    where c.weigh_in and c.dow = c.weigh_in_day
      and not exists (
        select 1 from public.weight_logs wl
        where wl.user_id = c.user_id and wl.logged_at >= now() - interval '6 days'
      )

    union all
    select c.user_id, 'checkin', c.today, time '18:00',
           'Your weekly check-in',
           'See how your week went and what to change next week.',
           '/dashboard', c.local_now
    from ctx c
    where c.checkin and c.dow = 7
      and not exists (
        select 1 from public.weekly_checkins k
        where k.user_id = c.user_id and k.week_start = c.today - 6
      )
  ),
  due as (
    select * from candidates d
    where d.local_now >= d.today + d.slot
      and d.local_now < d.today + d.slot + interval '30 minutes'
  ),
  claimed as (
    insert into private.reminder_log (user_id, kind, local_day, slot)
    select d.user_id, d.kind, d.today, d.slot from due d
    on conflict do nothing
    returning reminder_log.user_id, reminder_log.kind, reminder_log.slot
  )
  select x.endpoint, x.p256dh, x.auth, d.kind, d.title, d.body, d.url
  from claimed cl
  join due d on d.user_id = cl.user_id and d.kind = cl.kind and d.slot = cl.slot
  join public.push_subscriptions x on x.user_id = cl.user_id;
end;
$$;
revoke all on function public.take_due_reminders(text) from public, authenticated;
grant execute on function public.take_due_reminders(text) to anon;

-- Phones that no longer accept notifications are forgotten.
create or replace function public.forget_push_subscription(p_secret text, p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.reminder_secret_ok(p_secret) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
end;
$$;
revoke all on function public.forget_push_subscription(text, text) from public, authenticated;
grant execute on function public.forget_push_subscription(text, text) to anon;

-- Asks the website to send what is due. Does nothing until the secret is set.
create or replace function private.ping_reminders()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret text;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'reminder_secret' limit 1;
  if secret is null then
    return;
  end if;
  perform net.http_post(
    url := 'https://fit.haidersajjad.com/api/reminders/send',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;
revoke all on function private.ping_reminders() from public, anon, authenticated;

select cron.schedule('fitai-reminders', '*/15 * * * *', 'select private.ping_reminders()');
