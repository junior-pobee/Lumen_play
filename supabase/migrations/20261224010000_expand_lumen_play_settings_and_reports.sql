alter table public.lumen_play_settings
add column if not exists preferences jsonb not null default '{}'::jsonb;

alter table public.direct_conversation_state add column if not exists last_opened_at timestamptz null;
alter table public.profiles add column if not exists is_profile_private boolean not null default false;

create or replace function public.save_lumen_play_preferences(p_preferences jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  saved_preferences jsonb;
begin
  if current_user_id is null then
    raise exception 'You must be signed in to update settings.';
  end if;

  if jsonb_typeof(p_preferences) <> 'object' or pg_column_size(p_preferences) > 16384 then
    raise exception 'Settings preferences are invalid.';
  end if;

  insert into public.lumen_play_settings (user_id, preferences)
  values (current_user_id, p_preferences)
  on conflict (user_id) do update
  set preferences = excluded.preferences,
      updated_at = now()
  returning preferences into saved_preferences;

  return saved_preferences;
end;
$$;

revoke all on function public.save_lumen_play_preferences(jsonb) from public, anon;
grant execute on function public.save_lumen_play_preferences(jsonb) to authenticated;

create table if not exists public.lumen_play_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  report_type text not null check (report_type in ('problem', 'account')),
  subject text not null check (char_length(btrim(subject)) between 3 and 160),
  details text not null check (char_length(btrim(details)) between 10 and 5000),
  reported_user_id uuid null references auth.users(id) on delete set null,
  status text not null default 'new' check (status in ('new', 'reviewing', 'resolved', 'dismissed')),
  email_status text not null default 'pending' check (email_status in ('pending', 'sent', 'failed')),
  email_message_id text null,
  email_error text null,
  created_at timestamptz not null default now()
);

alter table public.lumen_play_reports enable row level security;

drop policy if exists "Users submit their own Lumen Play reports" on public.lumen_play_reports;
create policy "Users submit their own Lumen Play reports"
on public.lumen_play_reports for insert
to authenticated
with check ((select auth.uid()) = reporter_id);

drop policy if exists "Lumen Play admin reads reports" on public.lumen_play_reports;
create policy "Lumen Play admin reads reports"
on public.lumen_play_reports for select
to authenticated
using (lower((select auth.jwt() ->> 'email')) = 'emmanuelpobee112@gmail.com');

drop policy if exists "Lumen Play admin updates reports" on public.lumen_play_reports;
create policy "Lumen Play admin updates reports"
on public.lumen_play_reports for update
to authenticated
using (lower((select auth.jwt() ->> 'email')) = 'emmanuelpobee112@gmail.com')
with check (lower((select auth.jwt() ->> 'email')) = 'emmanuelpobee112@gmail.com');

grant insert on public.lumen_play_reports to authenticated;
grant select, update on public.lumen_play_reports to authenticated;

alter table public.creator_notifications drop constraint if exists creator_notifications_notification_type_check;
alter table public.creator_notifications add constraint creator_notifications_notification_type_check check (notification_type = any (array['follow'::text, 'group_request'::text, 'support_report'::text]));

alter table public.creator_notifications add column if not exists support_report_id uuid null references public.lumen_play_reports(id) on delete set null;

create or replace function public.notify_admin_of_lumen_play_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin_user_id uuid;
begin
  select u.id into admin_user_id
  from auth.users as u
  where lower(u.email) = 'emmanuelpobee112@gmail.com'
  limit 1;

  if admin_user_id is not null then
    insert into public.creator_notifications (recipient_id, actor_id, notification_type, support_report_id)
    values (admin_user_id, new.reporter_id, 'support_report', new.id);
  end if;

  return new;
end;
$$;

revoke all on function public.notify_admin_of_lumen_play_report() from public, anon, authenticated;

drop trigger if exists lumen_play_report_admin_notification on public.lumen_play_reports;
create trigger lumen_play_report_admin_notification
after insert on public.lumen_play_reports
for each row
execute function public.notify_admin_of_lumen_play_report();


create or replace function public.enforce_lumen_play_message_preferences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  participant_one uuid;
  participant_two uuid;
  recipient_id uuid;
  message_policy text;
begin
  select c.user_one, c.user_two
  into participant_one, participant_two
  from public.direct_conversations as c
  where c.id = new.conversation_id;

  if participant_one is null or new.sender_id not in (participant_one, participant_two) then
    raise exception 'This conversation is unavailable.';
  end if;

  recipient_id := case when new.sender_id = participant_one then participant_two else participant_one end;

  if exists (
    select 1
    from public.lumen_play_blocked_users as b
    where (b.blocker_id = new.sender_id and b.blocked_user_id = recipient_id)
       or (b.blocker_id = recipient_id and b.blocked_user_id = new.sender_id)
  ) then
    raise exception 'This conversation is unavailable.';
  end if;

  select coalesce(s.preferences #>> '{privacy,whoCanMessage}', 'everyone')
  into message_policy
  from public.lumen_play_settings as s
  where s.user_id = recipient_id;

  message_policy := coalesce(message_policy, 'everyone');

  if message_policy = 'nobody' then
    raise exception 'This person is not accepting private messages.';
  end if;

  if message_policy = 'following' and not exists (
    select 1
    from public.creator_follows as f
    where f.follower_id = recipient_id
      and f.creator_id = new.sender_id
  ) then
    raise exception 'This person only accepts messages from creators they follow.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_lumen_play_message_preferences() from public, anon, authenticated;

drop trigger if exists enforce_lumen_play_message_preferences on public.direct_messages;
create trigger enforce_lumen_play_message_preferences
before insert on public.direct_messages
for each row
execute function public.enforce_lumen_play_message_preferences();
