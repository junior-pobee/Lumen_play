revoke all on public.lumen_play_settings from public, anon, authenticated;

create or replace function public.apply_lumen_play_post_lifetime()
returns trigger
language plpgsql
security definer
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

create or replace function public.get_lumen_play_settings()
returns table (
  post_lifetime_hours integer,
  has_password boolean,
  initialized boolean
)
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'You must be signed in to view settings.';
  end if;

  return query
  select s.post_lifetime_hours, s.settings_password_hash is not null, true
  from public.lumen_play_settings as s
  where s.user_id = current_user_id;

  if not found then
    return query select null::integer, false, false;
  end if;
end;
$$;

create or replace function public.verify_lumen_play_settings_password(p_password text)
returns boolean
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  current_user_id uuid := (select auth.uid());
  stored_hash text;
begin
  if current_user_id is null then
    return false;
  end if;

  select s.settings_password_hash
  into stored_hash
  from public.lumen_play_settings as s
  where s.user_id = current_user_id;

  if stored_hash is null then
    return false;
  end if;

  return extensions.crypt(p_password, stored_hash) = stored_hash;
end;
$$;

revoke all on function public.apply_lumen_play_post_lifetime() from public, anon, authenticated;
revoke all on function public.get_lumen_play_settings() from public, anon;
revoke all on function public.verify_lumen_play_settings_password(text) from public, anon;
grant execute on function public.get_lumen_play_settings() to authenticated;
grant execute on function public.verify_lumen_play_settings_password(text) to authenticated;