drop policy if exists "lumen_group_members_can_join_realtime" on realtime.messages;
drop policy if exists "lumen_group_members_can_send_group_realtime" on realtime.messages;

create policy "lumen_group_members_can_join_realtime"
on realtime.messages
for select
to authenticated
using (
  realtime.topic() like 'lumen-group-call:%'
  and public.lumen_group_is_member(split_part(realtime.topic(), ':', 2)::uuid)
);

create policy "lumen_group_members_can_send_group_realtime"
on realtime.messages
for insert
to authenticated
with check (
  realtime.topic() like 'lumen-group-call:%'
  and realtime.messages.extension = 'broadcast'
  and public.lumen_group_is_member(split_part(realtime.topic(), ':', 2)::uuid)
);