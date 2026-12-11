drop policy if exists lumen_group_members_delete on public.lumen_group_members;
create policy lumen_group_members_delete on public.lumen_group_members for delete to authenticated
using (
  public.lumen_is_groups_admin()
  or ((user_id = auth.uid() or public.lumen_group_can_manage(group_id)) and role <> 'owner')
);