-- Accounts with two-factor authentication must have entered a code in the
-- session before the database returns or changes any of their data. Accounts
-- without it are not affected.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.second_factor_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    or not exists (
      select 1
      from auth.mfa_factors f
      where f.user_id = (select auth.uid())
        and f.status = 'verified'
    );
$$;

revoke execute on function private.second_factor_ok() from public, anon;
grant execute on function private.second_factor_ok() to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles', 'meals', 'water_logs', 'weight_logs', 'activities',
    'workout_exercises', 'workout_sets', 'workout_plans', 'fitness_goals',
    'fitness_onboarding'
  ]
  loop
    execute format(
      'drop policy if exists "Second factor when enabled" on public.%I',
      table_name
    );
    execute format(
      'create policy "Second factor when enabled" on public.%I
         as restrictive for all to authenticated
         using ((select private.second_factor_ok()))
         with check ((select private.second_factor_ok()))',
      table_name
    );
  end loop;
end $$;
