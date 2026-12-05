-- Saved meals and recipes, body measurements with progress photos, and weekly
-- check-ins. Each person reaches only their own rows, and accounts with
-- two-factor authentication need their code first, as in every other table.

create table if not exists public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'meal' check (kind in ('meal', 'recipe')),
  name text not null check (char_length(name) between 1 and 100),
  meal_type text check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  -- A recipe is made for this many portions. A meal is one.
  servings numeric not null default 1 check (servings > 0 and servings <= 100),
  ingredients jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array'),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists saved_meals_user on public.saved_meals (user_id, last_used_at desc nulls last);

create table if not exists public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_at timestamptz not null default now(),
  weight_kg numeric check (weight_kg between 20 and 350),
  waist_cm numeric check (waist_cm between 30 and 250),
  chest_cm numeric check (chest_cm between 30 and 250),
  hips_cm numeric check (hips_cm between 30 and 250),
  arm_cm numeric check (arm_cm between 10 and 100),
  thigh_cm numeric check (thigh_cm between 20 and 150),
  neck_cm numeric check (neck_cm between 15 and 80),
  body_fat_pct numeric check (body_fat_pct between 2 and 70),
  notes text check (char_length(notes) <= 500),
  -- Paths in the progress-photos bucket, with the pose: front, side or back.
  photos jsonb not null default '[]' check (jsonb_typeof(photos) = 'array'),
  created_at timestamptz not null default now()
);
create index if not exists body_measurements_user on public.body_measurements (user_id, measured_at desc);

create table if not exists public.weekly_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  report jsonb not null,
  applied boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

do $$
declare
  table_name text;
begin
  foreach table_name in array array['saved_meals', 'body_measurements', 'weekly_checkins']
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

-- Progress photos: private. The first folder of every file is its owner's id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Own progress photos" on storage.objects;
create policy "Own progress photos" on storage.objects for all to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.second_factor_ok())
  )
  with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.second_factor_ok())
  );
