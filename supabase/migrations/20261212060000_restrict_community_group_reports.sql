drop policy if exists lumen_group_reports_insert on public.lumen_group_reports;
create policy lumen_group_reports_insert
on public.lumen_group_reports
for insert
to authenticated
with check (
  reporter_id = (select auth.uid())
  and message_id is not null
  and public.lumen_group_is_member(group_id)
  and exists (
    select 1
    from public.lumen_group_messages m
    where m.id = message_id
      and m.group_id = lumen_group_reports.group_id
      and m.sender_id <> (select auth.uid())
  )
);