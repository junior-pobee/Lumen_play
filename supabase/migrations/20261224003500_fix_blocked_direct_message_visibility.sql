drop policy if exists "Participants read their direct conversations" on public.direct_conversations;
create policy "Participants read their direct conversations"
on public.direct_conversations
for select
to authenticated
using (
  (auth.uid() = user_one or auth.uid() = user_two)
  and not exists (
    select 1
    from public.lumen_play_blocked_users b
    where
      (b.blocker_id = direct_conversations.user_one and b.blocked_user_id = direct_conversations.user_two)
      or
      (b.blocker_id = direct_conversations.user_two and b.blocked_user_id = direct_conversations.user_one)
  )
);

drop policy if exists "Participants read messages not hidden from them" on public.direct_messages;
create policy "Participants read messages not hidden from them"
on public.direct_messages
for select
to authenticated
using (
  exists (
    select 1
    from public.direct_conversations c
    where c.id = direct_messages.conversation_id
      and (auth.uid() = c.user_one or auth.uid() = c.user_two)
      and not exists (
        select 1
        from public.lumen_play_blocked_users b
        where
          (b.blocker_id = c.user_one and b.blocked_user_id = c.user_two)
          or
          (b.blocker_id = c.user_two and b.blocked_user_id = c.user_one)
      )
  )
  and not exists (
    select 1
    from public.direct_message_hides h
    where h.message_id = direct_messages.id
      and h.user_id = auth.uid()
  )
);