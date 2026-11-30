-- Long timed sets (up to two hours, in seconds) are stored in reps.
alter table public.workout_exercises
  drop constraint if exists workout_exercises_reps_check;
alter table public.workout_exercises
  add constraint workout_exercises_reps_check check (reps > 0 and reps <= 7200);

-- Sets must belong to the user's own exercise in the same workout.
drop policy if exists "Users can view their own workout sets" on public.workout_sets;
drop policy if exists "Users can insert their own workout sets" on public.workout_sets;
drop policy if exists "Users can update their own workout sets" on public.workout_sets;
drop policy if exists "Users can delete their own workout sets" on public.workout_sets;
drop policy if exists "Users manage their own workout sets" on public.workout_sets;

create policy "Users manage their own workout sets"
  on public.workout_sets
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.workout_exercises e
      where e.id = workout_sets.exercise_id
        and e.activity_id = workout_sets.activity_id
        and e.user_id = (select auth.uid())
    )
  );

-- Same rules as before, for signed-in users only and evaluated once per query.
drop policy if exists "Users can manage own workout exercises" on public.workout_exercises;
create policy "Users can manage own workout exercises"
  on public.workout_exercises
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.activities a
      where a.id = workout_exercises.activity_id
        and a.user_id = (select auth.uid())
    )
  );

alter policy "Users can read their own onboarding" on public.fitness_onboarding
  using ((select auth.uid()) = user_id);
alter policy "Users can create their own onboarding" on public.fitness_onboarding
  with check ((select auth.uid()) = user_id);
alter policy "Users can update their own onboarding" on public.fitness_onboarding
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists workout_sets_activity_id_idx
  on public.workout_sets (activity_id);

-- Visitors need no table access. Signed-in users need only row operations;
-- row-level security does not cover truncate.
revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Only the sign-up trigger should run this.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
