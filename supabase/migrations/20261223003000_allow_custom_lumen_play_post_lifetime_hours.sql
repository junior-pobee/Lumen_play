alter table public.lumen_play_settings
drop constraint if exists lumen_play_settings_post_lifetime_hours_check;

alter table public.lumen_play_settings
add constraint lumen_play_settings_post_lifetime_hours_check
check (post_lifetime_hours is null or post_lifetime_hours >= 1);

create or replace function public.save_lumen_play_settings(
  p_post_lifetime_hours integer,
  p_password text default null,
  p_clear_password boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'You must be signed in to update settings.';
  end if;

  if p_post_lifetime_hours is not null and p_post_lifetime_hours < 1 then
    raise exception 'Post expiry must be at least 1 hour.';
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

revoke all on function public.save_lumen_play_settings(integer, text, boolean) from public, anon;
grant execute on function public.save_lumen_play_settings(integer, text, boolean) to authenticated;