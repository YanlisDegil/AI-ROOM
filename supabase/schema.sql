-- AI ROOM shared conversation memory and server-side request limits.
-- Run this file once in the Supabase SQL Editor for the AI ROOM project.

create extension if not exists pgcrypto;

create table if not exists public.ai_room_sessions (
  id uuid primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_room_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.ai_room_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_room_messages_session_created_idx
  on public.ai_room_messages (session_id, created_at desc);

create table if not exists public.ai_room_agent_runs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.ai_room_sessions(id) on delete cascade,
  request_id uuid not null,
  agent text not null check (agent in ('Planner', 'Coder', 'Reviewer', 'Tester')),
  status text not null check (status in ('completed', 'failed')),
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
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0
);

alter table public.ai_room_sessions enable row level security;
alter table public.ai_room_messages enable row level security;
alter table public.ai_room_agent_runs enable row level security;
alter table public.ai_room_rate_limits enable row level security;

revoke all on public.ai_room_sessions from anon, authenticated;
revoke all on public.ai_room_messages from anon, authenticated;
revoke all on public.ai_room_agent_runs from anon, authenticated;
revoke all on public.ai_room_rate_limits from anon, authenticated;

grant all on public.ai_room_sessions to service_role;
grant all on public.ai_room_messages to service_role;
grant all on public.ai_room_agent_runs to service_role;
grant all on public.ai_room_rate_limits to service_role;

create or replace function public.ai_room_consume_rate_limit(
  p_bucket_key text,
  p_limit integer default 3,
  p_window_seconds integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
begin
  insert into public.ai_room_rate_limits (bucket_key, window_started_at, request_count)
  values (p_bucket_key, now(), 1)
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
  returning request_count into current_count;

  return current_count <= p_limit;
end;
$$;

revoke all on function public.ai_room_consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_room_consume_rate_limit(text, integer, integer) to service_role;
