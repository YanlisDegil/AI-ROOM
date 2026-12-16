-- Keep conversation ordering accurate when a conversation is edited.
-- Safe to apply more than once. No credentials are required.

create or replace function public.set_conversation_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists conversations_set_updated_at
  on public.conversations;

create trigger conversations_set_updated_at
before update on public.conversations
for each row
execute function public.set_conversation_updated_at();
