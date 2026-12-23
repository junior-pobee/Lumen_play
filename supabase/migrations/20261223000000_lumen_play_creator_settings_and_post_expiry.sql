create table if not exists public.lumen_play_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  post_lifetime_hours integer null check (post_lifetime_hours is null or post_lifetime_hours between 1 and 8760),
  settings_password_hash text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.lumen_play_settings enable row level security;

drop policy if exists "Users read their own Lumen Play settings" on public.lumen_play_settings;
create policy "Users read their own Lumen Play settings"
on public.lumen_play_settings for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users create their own Lumen Play settings" on public.lumen_play_settings;
create policy "Users create their own Lumen Play settings"
on public.lumen_play_settings for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users update their own Lumen Play settings" on public.lumen_play_settings;
create policy "Users update their own Lumen Play settings"
on public.lumen_play_settings for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

grant select, insert, update on public.lumen_play_settings to authenticated;

alter table public.videos add column if not exists expires_at timestamptz null;

drop policy if exists "Public videos and own videos are readable" on public.videos;
create policy "Public videos and own videos are readable"
on public.videos for select
to anon, authenticated
using (
  (expires_at is null or expires_at > now())
  and (
    (status = 'published' and visibility = 'public')
    or (select auth.uid()) = user_id
  )
);

create or replace function public.apply_lumen_play_post_lifetime()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  lifetime_hours integer;
begin
  select s.post_lifetime_hours
  into lifetime_hours
  from public.lumen_play_settings as s
  where s.user_id = new.user_id;

  if lifetime_hours is null then
    new.expires_at := null;
  else
    new.expires_at := new.created_at + make_interval(hours => lifetime_hours);
  end if;

  return new;
end;
$$;

drop trigger if exists set_lumen_play_post_expiry on public.videos;
create trigger set_lumen_play_post_expiry
before insert on public.videos
for each row
execute function public.apply_lumen_play_post_lifetime();

create or replace function public.get_lumen_play_settings()
returns table (
  post_lifetime_hours integer,
  has_password boolean,
  initialized boolean
)
language sql
security invoker
set search_path = ''
stable
as $$
  select
    s.post_lifetime_hours,
    s.settings_password_hash is not null,
    true
  from public.lumen_play_settings as s
  where s.user_id = (select auth.uid())
  union all
  select null::integer, false, false
  where not exists (
    select 1 from public.lumen_play_settings as s
    where s.user_id = (select auth.uid())
  )
  limit 1;
$$;

create or replace function public.save_lumen_play_settings(
  p_post_lifetime_hours integer,
  p_password text default null,
  p_clear_password boolean default false
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'You must be signed in to update settings.';
  end if;

  if p_post_lifetime_hours is not null and p_post_lifetime_hours not between 1 and 8760 then
    raise exception 'Post expiry must be between 1 and 8760 hours.';
  end if;

  if p_password is not null and length(p_password) < 6 then
    raise exception 'Settings password must contain at least 6 characters.';
  end if;

  insert into public.lumen_play_settings (user_id, post_lifetime_hours, settings_password_hash)
  values (
    current_user_id,
    p_post_lifetime_hours,
    case when p_password is null then null else extensions.crypt(p_password, extensions.gen_salt('bf')) end
  )
  on conflict (user_id) do update
  set post_lifetime_hours = excluded.post_lifetime_hours,
      settings_password_hash = case
        when p_password is not null then extensions.crypt(p_password, extensions.gen_salt('bf'))
        when p_clear_password then null
        else public.lumen_play_settings.settings_password_hash
      end,
      updated_at = now();

  update public.videos
  set expires_at = case
    when p_post_lifetime_hours is null then null
    else created_at + make_interval(hours => p_post_lifetime_hours)
  end
  where user_id = current_user_id;
end;
$$;

create or replace function public.verify_lumen_play_settings_password(p_password text)
returns boolean
language sql
security invoker
set search_path = ''
stable
as $$
  select coalesce(
    extensions.crypt(p_password, s.settings_password_hash) = s.settings_password_hash,
    false
  )
  from public.lumen_play_settings as s
  where s.user_id = (select auth.uid())
  union all
  select false
  where not exists (
    select 1 from public.lumen_play_settings as s
    where s.user_id = (select auth.uid())
  )
  limit 1;
$$;

revoke all on function public.get_lumen_play_settings() from public, anon;
revoke all on function public.save_lumen_play_settings(integer, text, boolean) from public, anon;
revoke all on function public.verify_lumen_play_settings_password(text) from public, anon;
grant execute on function public.get_lumen_play_settings() to authenticated;
grant execute on function public.save_lumen_play_settings(integer, text, boolean) to authenticated;
grant execute on function public.verify_lumen_play_settings_password(text) to authenticated;