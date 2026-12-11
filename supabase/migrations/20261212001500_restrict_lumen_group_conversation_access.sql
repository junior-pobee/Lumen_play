drop policy if exists lumen_group_messages_select on public.lumen_group_messages;
create policy lumen_group_messages_select
on public.lumen_group_messages
for select
to authenticated
using (public.lumen_group_is_member(group_id));

drop policy if exists lumen_group_members_select on public.lumen_group_members;
create policy lumen_group_members_select
on public.lumen_group_members
for select
to authenticated
using (user_id = auth.uid() or public.lumen_group_is_member(group_id));

drop policy if exists lumen_group_members_insert on public.lumen_group_members;
create policy lumen_group_members_insert
on public.lumen_group_members
for insert
to authenticated
with check (public.lumen_group_can_manage(group_id));
