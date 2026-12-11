create table if not exists public.lumen_groups (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 3 and 60),
  purpose text not null check (char_length(trim(purpose)) between 10 and 1200),
  policies text not null check (char_length(trim(policies)) between 10 and 5000),
  status text not null default 'pending' check (status in ('pending','active','rejected','suspended','terminated')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.lumen_group_members (
  group_id uuid not null references public.lumen_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  added_by uuid references auth.users(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (group_id,user_id)
);
create table if not exists public.lumen_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.lumen_groups(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create table if not exists public.lumen_group_reports (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.lumen_groups(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid references public.lumen_group_messages(id) on delete set null,
  reason text not null check (char_length(trim(reason)) between 5 and 1200),
  status text not null default 'open' check (status in ('open','reviewed','dismissed','actioned')),
  created_at timestamptz not null default now()
);
create index if not exists lumen_groups_status_created_idx on public.lumen_groups(status, created_at desc);
create index if not exists lumen_group_members_user_idx on public.lumen_group_members(user_id, joined_at desc);
create index if not exists lumen_group_messages_group_created_idx on public.lumen_group_messages(group_id, created_at desc);
create index if not exists lumen_group_reports_created_idx on public.lumen_group_reports(created_at desc);
create or replace function public.lumen_is_groups_admin()
returns boolean language sql stable security definer set search_path = public, auth
as $$ select lower(coalesce(auth.jwt() ->> 'email','')) = 'emmanuelpobee112@gmail.com'; $$;
create or replace function public.lumen_group_is_member(target_group uuid)
returns boolean language sql stable security definer set search_path = public, auth
as $$ select exists (select 1 from public.lumen_group_members m join public.lumen_groups g on g.id=m.group_id where m.group_id=target_group and m.user_id=auth.uid() and g.status='active'); $$;
create or replace function public.lumen_approve_group(target_group uuid)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare group_owner uuid;
begin
  if not public.lumen_is_groups_admin() then raise exception 'Only the designated administrator can approve group requests.'; end if;
  select creator_id into group_owner from public.lumen_groups where id=target_group and status='pending' for update;
  if group_owner is null then raise exception 'Pending group request not found.'; end if;
  update public.lumen_groups set status='active',approved_at=now(),updated_at=now() where id=target_group;
  insert into public.lumen_group_members(group_id,user_id,role,added_by) values(target_group,group_owner,'owner',auth.uid()) on conflict (group_id,user_id) do update set role='owner';
end;
$$;
create or replace function public.lumen_moderate_group(target_group uuid,next_status text)
returns void language plpgsql security definer set search_path = public, auth
as $$
begin
  if not public.lumen_is_groups_admin() then raise exception 'Only the designated administrator can moderate groups.'; end if;
  if next_status not in ('suspended','terminated','active','rejected') then raise exception 'Invalid moderation status.'; end if;
  update public.lumen_groups set status=next_status,updated_at=now() where id=target_group;
  if not found then raise exception 'Group not found.'; end if;
end;
$$;
alter table public.lumen_groups enable row level security;
alter table public.lumen_group_members enable row level security;
alter table public.lumen_group_messages enable row level security;
alter table public.lumen_group_reports enable row level security;
drop policy if exists lumen_groups_select on public.lumen_groups;
create policy lumen_groups_select on public.lumen_groups for select to authenticated using (public.lumen_is_groups_admin() or creator_id=auth.uid() or exists(select 1 from public.lumen_group_members m where m.group_id=id and m.user_id=auth.uid()));
drop policy if exists lumen_groups_insert on public.lumen_groups;
create policy lumen_groups_insert on public.lumen_groups for insert to authenticated with check (creator_id=auth.uid() and status='pending');
drop policy if exists lumen_group_members_select on public.lumen_group_members;
create policy lumen_group_members_select on public.lumen_group_members for select to authenticated using (public.lumen_is_groups_admin() or user_id=auth.uid() or public.lumen_group_is_member(group_id));
drop policy if exists lumen_group_members_insert on public.lumen_group_members;
create policy lumen_group_members_insert on public.lumen_group_members for insert to authenticated with check (public.lumen_is_groups_admin() or exists(select 1 from public.lumen_group_members mine where mine.group_id=group_id and mine.user_id=auth.uid() and mine.role in ('owner','admin')));
drop policy if exists lumen_group_members_delete on public.lumen_group_members;
create policy lumen_group_members_delete on public.lumen_group_members for delete to authenticated using (public.lumen_is_groups_admin() or (user_id=auth.uid() and role<>'owner') or public.lumen_group_can_manage(group_id));
drop policy if exists lumen_group_messages_select on public.lumen_group_messages;
create policy lumen_group_messages_select on public.lumen_group_messages for select to authenticated using (public.lumen_group_is_member(group_id) or public.lumen_is_groups_admin());
drop policy if exists lumen_group_messages_insert on public.lumen_group_messages;
create policy lumen_group_messages_insert on public.lumen_group_messages for insert to authenticated with check (sender_id=auth.uid() and public.lumen_group_is_member(group_id));
drop policy if exists lumen_group_reports_insert on public.lumen_group_reports;
create policy lumen_group_reports_insert on public.lumen_group_reports for insert to authenticated with check (reporter_id=auth.uid() and public.lumen_group_is_member(group_id));
drop policy if exists lumen_group_reports_select on public.lumen_group_reports;
create policy lumen_group_reports_select on public.lumen_group_reports for select to authenticated using (public.lumen_is_groups_admin());
grant execute on function public.lumen_is_groups_admin() to authenticated;
grant execute on function public.lumen_group_is_member(uuid) to authenticated;
grant execute on function public.lumen_approve_group(uuid) to authenticated;
grant execute on function public.lumen_moderate_group(uuid,text) to authenticated;
do $$
begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='lumen_groups') then alter publication supabase_realtime add table public.lumen_groups; end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='lumen_group_members') then alter publication supabase_realtime add table public.lumen_group_members; end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='lumen_group_messages') then alter publication supabase_realtime add table public.lumen_group_messages; end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='lumen_group_reports') then alter publication supabase_realtime add table public.lumen_group_reports; end if;
end $$;