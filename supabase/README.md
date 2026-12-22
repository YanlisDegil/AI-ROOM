# Supabase setup notes

This folder contains the initial database migrations for AI ROOM.

## Current migration order

Apply these files in order, only after confirming that this is the intended Supabase project:

1. `migrations/001_initial_chat_schema.sql` — creates conversations and messages with initial RLS policies.
2. `migrations/002_conversation_updated_at.sql` — updates a conversation timestamp when the conversation row changes.
3. `migrations/003_restrict_client_message_writes.sql` — restricts direct client inserts and updates to user-authored messages.
4. `migrations/004_restrict_client_message_deletes.sql` — restricts direct client deletes to user-authored messages.
5. `migrations/005_touch_conversation_on_new_message.sql` — updates the parent conversation timestamp after a message is inserted.

## Important: repository files are not applied migrations

Committing SQL files to GitHub does not execute them in Supabase. Do not mark the database as configured until the migrations have been applied to the correct project and verified.

Before applying:
- Confirm the Supabase project belongs to AI ROOM.
- Check whether any of these tables, functions, triggers, or policies already exist.
- Back up important data before changing an existing database.
- Review each SQL file and apply the files in the order above.

## Basic verification

After applying, use the Supabase SQL Editor to inspect the database:
- Tables: `public.conversations` and `public.messages`
- RLS: enabled on both tables
- Trigger on `public.conversations`: `conversations_set_updated_at`
- Trigger on `public.messages`: `messages_touch_conversation`

Then test with two separate test users:
- Each user can only read their own conversations and messages.
- A user can directly insert, update, and delete only their own user-authored messages.
- A new message updates the matching conversation's `updated_at` value.

Do not use a service-role key in browser code. Provider keys and any Supabase privileged key must remain server-side in secure environment variables.
