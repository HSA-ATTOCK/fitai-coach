-- Says whether an email has an account, so that the login, password reset
-- and confirmation screens can give a clear answer.
--
-- This lets anyone learn whether an address is registered, so it is slowed
-- down: 10 checks per device in 10 minutes, 30 a day, and 1000 an hour for
-- everyone together. Past a limit it answers 'limited' and the screens fall
-- back to their usual wording. Devices are kept only as a hash, for a day.

create table if not exists private.account_lookups (
  who text not null,
  at timestamptz not null default now()
);

create index if not exists account_lookups_who_at on private.account_lookups (who, at);
create index if not exists account_lookups_at on private.account_lookups (at);

alter table private.account_lookups enable row level security;

create or replace function public.account_status(p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  headers json := coalesce(nullif(current_setting('request.headers', true), '')::json, '{}'::json);
  v_email text := lower(trim(coalesce(p_email, '')));
  v_who text;
  v_confirmed timestamptz;
begin
  if length(v_email) not between 3 and 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return 'invalid';
  end if;

  -- Cloudflare sets cf-connecting-ip itself, so a caller cannot fake it.
  v_who := md5(coalesce(
    nullif(headers ->> 'cf-connecting-ip', ''),
    nullif(headers ->> 'x-real-ip', ''),
    nullif(trim(split_part(headers ->> 'x-forwarded-for', ',', 1)), ''),
    'unknown'
  ));

  perform pg_advisory_xact_lock(hashtextextended('account_status:' || v_who, 0));

  if (select count(*) from private.account_lookups l where l.who = v_who and l.at > now() - interval '10 minutes') >= 10
    or (select count(*) from private.account_lookups l where l.who = v_who and l.at > now() - interval '1 day') >= 30
    or (select count(*) from private.account_lookups l where l.at > now() - interval '1 hour') >= 1000
  then
    return 'limited';
  end if;

  insert into private.account_lookups (who) values (v_who);
  if random() < 0.05 then
    delete from private.account_lookups l where l.at < now() - interval '1 day';
  end if;

  select u.email_confirmed_at into v_confirmed
  from auth.users u
  where lower(u.email) = v_email and u.deleted_at is null
  limit 1;

  if not found then
    return 'none';
  end if;
  return case when v_confirmed is null then 'unconfirmed' else 'ok' end;
end;
$$;

revoke all on function public.account_status(text) from public;
grant execute on function public.account_status(text) to anon, authenticated;
