-- Saved workout plans. Each user can only see and change their own.
create table if not exists public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  exercises jsonb not null default '[]'::jsonb
    check (jsonb_typeof(exercises) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workout_plans_user_updated_idx
  on public.workout_plans (user_id, updated_at desc);

alter table public.workout_plans enable row level security;

revoke all on public.workout_plans from anon;
grant select, insert, update, delete on public.workout_plans to authenticated;

drop policy if exists "Users manage their own workout plans"
  on public.workout_plans;

create policy "Users manage their own workout plans"
  on public.workout_plans
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
