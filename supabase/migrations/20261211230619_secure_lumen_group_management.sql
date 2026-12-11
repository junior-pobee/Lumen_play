create or replace function public.lumen_group_can_manage(target_group uuid)
returns boolean language sql stable security definer set search_path = public, auth
as $$ select exists(select 1 from public.lumen_group_members where group_id=target_group and user_id=auth.uid() and role in ('owner','admin')); $$;
create or replace function public.lumen_delete_group(target_group uuid)
returns void language plpgsql security definer set search_path = public, auth
as $$
begin
 if not public.lumen_is_groups_admin() then raise exception 'Only the designated administrator can permanently delete groups.'; end if;
 delete from public.lumen_groups where id=target_group;
 if not found then raise exception 'Group not found.'; end if;
end;
$$;
create or replace function public.lumen_update_group_report(target_report uuid,next_status text)
returns void language plpgsql security definer set search_path = public, auth
as $$
begin
 if not public.lumen_is_groups_admin() then raise exception 'Only the designated administrator can update reports.'; end if;
 if next_status not in ('reviewed','dismissed','actioned') then raise exception 'Invalid report status.'; end if;
 update public.lumen_group_reports set status=next_status where id=target_report;
 if not found then raise exception 'Report not found.'; end if;
end;
$$;
drop policy if exists lumen_group_members_insert on public.lumen_group_members;
create policy lumen_group_members_insert on public.lumen_group_members for insert to authenticated with check (public.lumen_is_groups_admin() or public.lumen_group_can_manage(group_id));
drop policy if exists lumen_group_members_delete on public.lumen_group_members;
create policy lumen_group_members_delete on public.lumen_group_members for delete to authenticated using (public.lumen_is_groups_admin() or ((user_id=auth.uid() or public.lumen_group_can_manage(group_id)) and role<>'owner'));
grant execute on function public.lumen_group_can_manage(uuid) to authenticated;
grant execute on function public.lumen_delete_group(uuid) to authenticated;
grant execute on function public.lumen_update_group_report(uuid,text) to authenticated;
drop policy if exists lumen_group_members_delete on public.lumen_group_members;
create policy lumen_group_members_delete on public.lumen_group_members for delete to authenticated using (public.lumen_is_groups_admin() or ((user_id=auth.uid() or public.lumen_group_can_manage(group_id)) and role<>'owner'));
