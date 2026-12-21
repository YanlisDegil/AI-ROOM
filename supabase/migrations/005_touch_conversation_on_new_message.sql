-- Keep a conversation at the top of the list when a new message arrives.
-- Apply after 001_initial_chat_schema.sql and 002_conversation_updated_at.sql.
-- No credentials or paid services are required.

create or replace function public.touch_conversation_after_message_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id
    and user_id = new.user_id;

  return new;
end;
$$;

drop trigger if exists messages_touch_conversation
  on public.messages;

create trigger messages_touch_conversation
after insert on public.messages
for each row
execute function public.touch_conversation_after_message_insert();
