-- Restrict direct client writes to user-authored messages.
-- Assistant messages should be written only by trusted server-side code.
-- Apply after 001_initial_chat_schema.sql.

drop policy if exists "Users can add messages to their conversations"
  on public.messages;

create policy "Users can add their own user messages"
  on public.messages
  for insert
  with check (
    auth.uid() = user_id
    and role = 'user'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update messages in their conversations"
  on public.messages;

create policy "Users can update their own user messages"
  on public.messages
  for update
  using (
    auth.uid() = user_id
    and role = 'user'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and c.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and role = 'user'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and c.user_id = auth.uid()
    )
  );
