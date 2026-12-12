create or replace function public.lumen_group_notify_message_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
 insert into public.lumen_group_notifications(group_id,recipient_id,actor_id,notification_type,message_id)
 select new.group_id,m.user_id,new.sender_id,'group_message',new.id
 from public.lumen_group_members m
 where m.group_id=new.group_id and m.user_id<>new.sender_id;
 return new;
end;
$$;
drop trigger if exists lumen_group_message_notification_trigger on public.lumen_group_messages;
create trigger lumen_group_message_notification_trigger
after insert on public.lumen_group_messages
for each row execute function public.lumen_group_notify_message_members();
drop policy if exists lumen_group_notifications_update on public.lumen_group_notifications;
create policy lumen_group_notifications_update on public.lumen_group_notifications
for update to authenticated
using(recipient_id=auth.uid() or (actor_id=auth.uid() and notification_type in ('group_call_invite','missed_group_audio_call','missed_group_video_call')))
with check(recipient_id=auth.uid() or (actor_id=auth.uid() and notification_type in ('group_call_invite','missed_group_audio_call','missed_group_video_call')));