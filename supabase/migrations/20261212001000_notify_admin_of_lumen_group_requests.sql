create or replace function public.notify_admin_of_lumen_group_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  admin_user_id uuid;
begin
  select id into admin_user_id
  from auth.users
  where lower(email) = 'emmanuelpobee112@gmail.com'
  limit 1;

  if admin_user_id is not null then
    insert into public.creator_notifications (recipient_id, actor_id, notification_type)
    values (admin_user_id, new.creator_id, 'group_request');
  end if;

  return new;
end;
$$;

revoke all on function public.notify_admin_of_lumen_group_request() from public, anon, authenticated;

drop trigger if exists lumen_group_request_admin_notification on public.lumen_groups;
create trigger lumen_group_request_admin_notification
after insert on public.lumen_groups
for each row
when (new.status = 'pending')
execute function public.notify_admin_of_lumen_group_request();
