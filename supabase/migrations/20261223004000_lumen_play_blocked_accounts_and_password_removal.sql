create table if not exists public.lumen_play_blocked_users (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_user_id),
  constraint lumen_play_blocked_users_no_self_block check (blocker_id <> blocked_user_id)
);

alter table public.lumen_play_blocked_users enable row level security;

create policy "Users view their own blocked accounts" on public.lumen_play_blocked_users for select to authenticated using (blocker_id = (select auth.uid()));
create policy "Users block accounts themselves" on public.lumen_play_blocked_users for insert to authenticated with check (blocker_id = (select auth.uid()) and blocked_user_id <> (select auth.uid()));
create policy "Users unblock accounts themselves" on public.lumen_play_blocked_users for delete to authenticated using (blocker_id = (select auth.uid()));
grant select, insert, delete on public.lumen_play_blocked_users to authenticated;

drop policy if exists "Participants read their direct conversations" on public.direct_conversations;
create policy "Participants read their direct conversations" on public.direct_conversations for select to authenticated
using (((select auth.uid()) = user_one or (select auth.uid()) = user_two) and not exists (
  select 1 from public.lumen_play_blocked_users b
  where b.blocker_id = case when (select auth.uid()) = user_one then user_two else user_one end
    and b.blocked_user_id = (select auth.uid())
));

drop policy if exists "Users create direct conversations they participate in" on public.direct_conversations;
create policy "Users create direct conversations they participate in" on public.direct_conversations for insert to authenticated
with check (((select auth.uid()) = user_one or (select auth.uid()) = user_two) and user_one < user_two and user_one <> user_two and not exists (
  select 1 from public.lumen_play_blocked_users b
  where (b.blocker_id = user_one and b.blocked_user_id = user_two) or (b.blocker_id = user_two and b.blocked_user_id = user_one)
));

drop policy if exists "Participants read messages not hidden from them" on public.direct_messages;
create policy "Participants read messages not hidden from them" on public.direct_messages for select to authenticated
using (exists (
  select 1 from public.direct_conversations c
  where c.id = direct_messages.conversation_id
    and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
    and not exists (
      select 1 from public.lumen_play_blocked_users b
      where b.blocker_id = case when (select auth.uid()) = c.user_one then c.user_two else c.user_one end
        and b.blocked_user_id = (select auth.uid())
    )
) and not exists (select 1 from public.direct_message_hides h where h.message_id = direct_messages.id and h.user_id = (select auth.uid())));

drop policy if exists "Participants send messages as themselves" on public.direct_messages;
create policy "Participants send messages as themselves" on public.direct_messages for insert to authenticated
with check (
  sender_id = (select auth.uid()) and char_length(body) <= 4000
  and (char_length(body) >= 1 or (attachment_path is not null and attachment_name is not null and attachment_mime_type is not null and attachment_size is not null and attachment_size >= 0 and attachment_path like (conversation_id::text || '/' || (select auth.uid())::text || '/%')))
  and exists (
    select 1 from public.direct_conversations c
    where c.id = direct_messages.conversation_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
      and not exists (select 1 from public.lumen_play_blocked_users b where (b.blocker_id = c.user_one and b.blocked_user_id = c.user_two) or (b.blocker_id = c.user_two and b.blocked_user_id = c.user_one))
  )
);

drop function if exists public.verify_lumen_play_settings_password(text);
drop function if exists public.get_lumen_play_settings();
drop function if exists public.save_lumen_play_settings(integer, text, boolean);
alter table public.lumen_play_settings drop column if exists settings_password_hash;

create function public.get_lumen_play_settings()
returns table (post_lifetime_hours integer, initialized boolean)
language plpgsql security definer set search_path = '' stable
as $$
declare current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then raise exception 'You must be signed in to view settings.'; end if;
  return query select s.post_lifetime_hours, true from public.lumen_play_settings s where s.user_id = current_user_id;
  if not found then return query select null::integer, false; end if;
end;
$$;

create function public.save_lumen_play_settings(p_post_lifetime_hours integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then raise exception 'You must be signed in to update settings.'; end if;
  if p_post_lifetime_hours is not null and p_post_lifetime_hours < 1 then raise exception 'Post expiry must be at least 1 hour.'; end if;
  insert into public.lumen_play_settings (user_id, post_lifetime_hours) values (current_user_id, p_post_lifetime_hours)
  on conflict (user_id) do update set post_lifetime_hours = excluded.post_lifetime_hours, updated_at = now();
  update public.videos set expires_at = case when p_post_lifetime_hours is null then null else created_at + make_interval(hours => p_post_lifetime_hours) end where user_id = current_user_id;
end;
$$;

revoke all on function public.get_lumen_play_settings() from public, anon;
revoke all on function public.save_lumen_play_settings(integer) from public, anon;
grant execute on function public.get_lumen_play_settings() to authenticated;
grant execute on function public.save_lumen_play_settings(integer) to authenticated;
