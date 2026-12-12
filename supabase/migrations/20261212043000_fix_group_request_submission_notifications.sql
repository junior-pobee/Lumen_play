alter table public.creator_notifications drop constraint if exists creator_notifications_notification_type_check;
alter table public.creator_notifications add constraint creator_notifications_notification_type_check check (notification_type in ('follow','group_request'));

create or replace function public.notify_admin_of_lumen_group_request()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  admin_user_id uuid;
begin
  select u.id into admin_user_id
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = 'emmanuelpobee112@gmail.com'
  limit 1;
  if admin_user_id is not null then
    insert into public.creator_notifications (recipient_id, actor_id, notification_type)
    values (admin_user_id, new.creator_id, 'group_request');
  end if;
  return new;
end;
$$;