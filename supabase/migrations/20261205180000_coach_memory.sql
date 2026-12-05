-- What the coach remembers about a person: injuries, dislikes, schedule,
-- equipment and so on. The person sees, changes and deletes every item.

create table if not exists public.coach_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('injury', 'dislike', 'like', 'schedule', 'equipment', 'goal', 'diet', 'other')),
  text text not null check (char_length(text) between 2 and 200),
  -- Learned in the chat, or added by the person.
  source text not null default 'you' check (source in ('chat', 'you')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists coach_memory_user on public.coach_memory (user_id, created_at);

alter table public.coach_memory enable row level security;
drop policy if exists "Own rows" on public.coach_memory;
create policy "Own rows" on public.coach_memory for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Second factor when enabled" on public.coach_memory;
create policy "Second factor when enabled" on public.coach_memory
  as restrictive for all to authenticated
  using ((select private.second_factor_ok()))
  with check ((select private.second_factor_ok()))
;
revoke all on public.coach_memory from anon;

-- At most 60 items per person, so the coach's notes stay short.
create or replace function private.coach_memory_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('coach_memory' || new.user_id::text, 0));
  if (select count(*) from public.coach_memory where user_id = new.user_id) >= 60 then
    raise exception 'FitAI remembers up to 60 things. Delete some in Profile first.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.coach_memory_limit() from public, anon, authenticated;

drop trigger if exists coach_memory_limit on public.coach_memory;
create trigger coach_memory_limit before insert on public.coach_memory
  for each row execute function private.coach_memory_limit();
