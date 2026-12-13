-- AI ROOM account-owned chat memory, agent activity and fixed per-user rate limits.
-- Apply only to the dedicated AI-ROOM Supabase project.
-- Runtime access uses the authenticated user's JWT and RLS; no service-role key is used.

create extension if not exists pgcrypto;

-- Existing Supabase projects may already install this automatic RLS event trigger.
-- Keep PostgreSQL's event trigger working, but remove direct Data API invocation rights.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end
$$;

create table if not exists public.ai_room_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Yeni konuşma',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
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

alter table public.ai_room_sessions enable row level security;
alter table public.ai_room_messages enable row level security;
alter table public.ai_room_agent_runs enable row level security;

revoke all on public.ai_room_sessions from anon, authenticated;
revoke all on public.ai_room_messages from anon, authenticated;
revoke all on public.ai_room_agent_runs from anon, authenticated;
grant select, insert, update, delete on public.ai_room_sessions to authenticated;
grant select, insert on public.ai_room_messages to authenticated;
grant select, insert on public.ai_room_agent_runs to authenticated;

drop policy if exists "ai_room_sessions_select_own" on public.ai_room_sessions;
create policy "ai_room_sessions_select_own" on public.ai_room_sessions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "ai_room_sessions_insert_own" on public.ai_room_sessions;
create policy "ai_room_sessions_insert_own" on public.ai_room_sessions
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "ai_room_sessions_update_own" on public.ai_room_sessions;
create policy "ai_room_sessions_update_own" on public.ai_room_sessions
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "ai_room_sessions_delete_own" on public.ai_room_sessions;
create policy "ai_room_sessions_delete_own" on public.ai_room_sessions
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "ai_room_messages_select_own" on public.ai_room_messages;
create policy "ai_room_messages_select_own" on public.ai_room_messages
  for select to authenticated using (exists (
    select 1 from public.ai_room_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));
drop policy if exists "ai_room_messages_insert_own" on public.ai_room_messages;
create policy "ai_room_messages_insert_own" on public.ai_room_messages
  for insert to authenticated with check (exists (
    select 1 from public.ai_room_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));

drop policy if exists "ai_room_agent_runs_select_own" on public.ai_room_agent_runs;
create policy "ai_room_agent_runs_select_own" on public.ai_room_agent_runs
  for select to authenticated using (exists (
    select 1 from public.ai_room_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));
drop policy if exists "ai_room_agent_runs_insert_own" on public.ai_room_agent_runs;
create policy "ai_room_agent_runs_insert_own" on public.ai_room_agent_runs
  for insert to authenticated with check (exists (
    select 1 from public.ai_room_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));

-- Quota records live in a non-exposed schema and are writable only through the RPC below.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.ai_room_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default pg_catalog.now(),
  request_count integer not null default 0
);
alter table private.ai_room_rate_limits enable row level security;
revoke all on private.ai_room_rate_limits from public, anon, authenticated;

create or replace function public.ai_room_consume_rate_limit()
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_user_id uuid := auth.uid();
  current_count integer;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  insert into private.ai_room_rate_limits (user_id, window_started_at, request_count)
  values (current_user_id, pg_catalog.now(), 1)
  on conflict (user_id) do update
  set
    request_count = case
      when private.ai_room_rate_limits.window_started_at <= pg_catalog.now() - interval '60 seconds'
        then 1
      else private.ai_room_rate_limits.request_count + 1
    end,
    window_started_at = case
      when private.ai_room_rate_limits.window_started_at <= pg_catalog.now() - interval '60 seconds'
        then pg_catalog.now()
      else private.ai_room_rate_limits.window_started_at
    end
  returning request_count into current_count;

  return current_count <= 3;
end;
$function$;

revoke all on function public.ai_room_consume_rate_limit() from public, anon;
grant execute on function public.ai_room_consume_rate_limit() to authenticated;
