-- Restrict client-side deletion to user-authored messages.
-- Assistant messages are managed by trusted server-side code.
-- Apply after 001_initial_chat_schema.sql and 003_restrict_client_message_writes.sql.

drop policy if exists "Users can delete messages in their conversations"
  on public.messages;

create policy "Users can delete their own user messages"
  on public.messages
  for delete
  using (
    auth.uid() = user_id
    and role = 'user'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and c.user_id = auth.uid()
    )
  );
