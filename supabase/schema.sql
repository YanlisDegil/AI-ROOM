-- AI ROOM account-owned chat memory and agent activity.
-- Run once in the dedicated AI-ROOM Supabase project.
-- The app uses the signed-in user's JWT; never give the app a service-role key.

create extension if not exists pgcrypto;

create table if not exists public.ai_room_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Yeni konuşma',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ai_room_sessions
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.ai_room_sessions
  add column if not exists title text not null default 'Yeni konuşma';
alter table public.ai_room_sessions
  alter column user_id set not null;

create index if not exists ai_room_sessions_user_updated_idx
  on public.ai_room_sessions (user_id, updated_at desc);

create table if not exists public.ai_room_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.ai_room_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_room_messages_session_created_idx
  on public.ai_room_messages (session_id, created_at asc);

create table if not exists public.ai_room_agent_runs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.ai_room_sessions(id) on delete cascade,
  request_id uuid not null,
  agent text not null check (agent in ('ULTRON', 'Planner', 'Coder', 'Reviewer', 'Tester')),
  status text not null check (status in ('queued', 'running', 'completed', 'failed', 'skipped')),
  provider text,
  model text,
  duration_ms integer not null default 0,
  error text,
  output text,
  created_at timestamptz not null default now()
);

create index if not exists ai_room_agent_runs_session_created_idx
  on public.ai_room_agent_runs (session_id, created_at desc);

create table if not exists public.ai_room_rate_limits (
  bucket_key text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0
);

alter table public.ai_room_rate_limits
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.ai_room_rate_limits
  alter column user_id set not null;

alter table public.ai_room_sessions enable row level security;
alter table public.ai_room_messages enable row level security;
alter table public.ai_room_agent_runs enable row level security;
alter table public.ai_room_rate_limits enable row level security;

revoke all on public.ai_room_sessions from anon, authenticated;
revoke all on public.ai_room_messages from anon, authenticated;
revoke all on public.ai_room_agent_runs from anon, authenticated;
revoke all on public.ai_room_rate_limits from anon, authenticated;

grant select, insert, update, delete on public.ai_room_sessions to authenticated;
grant select, insert on public.ai_room_messages to authenticated;
grant select, insert on public.ai_room_agent_runs to authenticated;
grant select, insert, update on public.ai_room_rate_limits to authenticated;

drop policy if exists "ai_room_sessions_select_own" on public.ai_room_sessions;
create policy "ai_room_sessions_select_own"
  on public.ai_room_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "ai_room_sessions_insert_own" on public.ai_room_sessions;
create policy "ai_room_sessions_insert_own"
  on public.ai_room_sessions for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "ai_room_sessions_update_own" on public.ai_room_sessions;
create policy "ai_room_sessions_update_own"
  on public.ai_room_sessions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "ai_room_sessions_delete_own" on public.ai_room_sessions;
create policy "ai_room_sessions_delete_own"
  on public.ai_room_sessions for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "ai_room_messages_select_own" on public.ai_room_messages;
create policy "ai_room_messages_select_own"
  on public.ai_room_messages for select to authenticated
  using (exists (
    select 1 from public.ai_room_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));
drop policy if exists "ai_room_messages_insert_own" on public.ai_room_messages;
create policy "ai_room_messages_insert_own"
  on public.ai_room_messages for insert to authenticated
  with check (exists (
    select 1 from public.ai_room_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));

drop policy if exists "ai_room_agent_runs_select_own" on public.ai_room_agent_runs;
create policy "ai_room_agent_runs_select_own"
  on public.ai_room_agent_runs for select to authenticated
  using (exists (
    select 1 from public.ai_room_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));
drop policy if exists "ai_room_agent_runs_insert_own" on public.ai_room_agent_runs;
create policy "ai_room_agent_runs_insert_own"
  on public.ai_room_agent_runs for insert to authenticated
  with check (exists (
    select 1 from public.ai_room_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));

drop policy if exists "ai_room_rate_limits_select_own" on public.ai_room_rate_limits;
create policy "ai_room_rate_limits_select_own"
  on public.ai_room_rate_limits for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "ai_room_rate_limits_insert_own" on public.ai_room_rate_limits;
create policy "ai_room_rate_limits_insert_own"
  on public.ai_room_rate_limits for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "ai_room_rate_limits_update_own" on public.ai_room_rate_limits;
create policy "ai_room_rate_limits_update_own"
  on public.ai_room_rate_limits for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.ai_room_consume_rate_limit(
  p_bucket_key text,
  p_limit integer default 3,
  p_window_seconds integer default 60
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_count integer;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.ai_room_rate_limits (bucket_key, user_id, window_started_at, request_count)
  values (p_bucket_key, current_user_id, now(), 1)
  on conflict (bucket_key) do update
  set
    request_count = case
      when public.ai_room_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
        then 1
      else public.ai_room_rate_limits.request_count + 1
    end,
    window_started_at = case
      when public.ai_room_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
        then now()
      else public.ai_room_rate_limits.window_started_at
    end
  where public.ai_room_rate_limits.user_id = current_user_id
  returning request_count into current_count;

  if current_count is null then return false; end if;
  return current_count <= p_limit;
end;
$$;

revoke all on function public.ai_room_consume_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.ai_room_consume_rate_limit(text, integer, integer) to authenticated;
