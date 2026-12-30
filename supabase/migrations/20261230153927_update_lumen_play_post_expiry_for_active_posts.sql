create or replace function public.save_lumen_play_settings(
  p_post_lifetime_hours integer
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

  if p_post_lifetime_hours is not null
    and (p_post_lifetime_hours < 1 or p_post_lifetime_hours > 8760) then
    raise exception 'Post expiry must be between 1 and 8760 hours.';
  end if;

  insert into public.lumen_play_settings (user_id, post_lifetime_hours)
  values (current_user_id, p_post_lifetime_hours)
  on conflict (user_id) do update
  set post_lifetime_hours = excluded.post_lifetime_hours,
      updated_at = now();

  update public.videos
  set expires_at = case
    when p_post_lifetime_hours is null then null
    else created_at + make_interval(hours => p_post_lifetime_hours)
  end
  where user_id = current_user_id
    and (expires_at is null or expires_at > now());
end;
$$;

revoke all on function public.save_lumen_play_settings(integer) from public, anon;
grant execute on function public.save_lumen_play_settings(integer) to authenticated;
