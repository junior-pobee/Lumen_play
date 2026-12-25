create or replace function public.save_lumen_play_preference(
  p_group text,
  p_key text,
  p_value jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  saved_preferences jsonb;
  boolean_key boolean := false;
begin
  if current_user_id is null then
    raise exception 'You must be signed in to update settings.';
  end if;

  if not (
    (p_group = 'appearance' and p_key = any(array['theme']))
    or (p_group = 'privacy' and p_key = any(array['whoCanMessage', 'onlineStatus', 'readReceipts', 'profileVisibility']))
    or (p_group = 'notifications' and p_key = any(array['messages', 'groups', 'posts', 'comments', 'sound', 'quietMode']))
    or (p_group = 'storage' and p_key = any(array['dataSaver']))
    or (p_group = 'chat' and p_key = any(array['enterToSend', 'wallpaper', 'messagePreview', 'fontSize', 'autoDownload']))
  ) then
    raise exception 'This setting is not supported.';
  end if;

  boolean_key := (p_group = 'privacy' and p_key in ('onlineStatus', 'readReceipts'))
    or (p_group = 'notifications')
    or (p_group = 'storage' and p_key = 'dataSaver')
    or (p_group = 'chat' and p_key in ('enterToSend', 'messagePreview', 'autoDownload'));

  if boolean_key and jsonb_typeof(p_value) <> 'boolean' then
    raise exception 'This setting requires a true or false value.';
  end if;

  if p_group = 'appearance' and p_key = 'theme'
    and (jsonb_typeof(p_value) <> 'string' or p_value #>> '{}' not in ('light', 'dark')) then
    raise exception 'Invalid appearance theme.';
  end if;

  if p_group = 'privacy' and p_key = 'whoCanMessage'
    and (jsonb_typeof(p_value) <> 'string' or p_value #>> '{}' not in ('everyone', 'following', 'nobody')) then
    raise exception 'Invalid message permission setting.';
  end if;

  if p_group = 'privacy' and p_key = 'profileVisibility'
    and (jsonb_typeof(p_value) <> 'string' or p_value #>> '{}' not in ('public', 'private')) then
    raise exception 'Invalid profile visibility setting.';
  end if;

  if p_group = 'chat' and p_key = 'wallpaper'
    and (jsonb_typeof(p_value) <> 'string' or p_value #>> '{}' not in ('default', 'sand', 'blue', 'plain')) then
    raise exception 'Invalid chat wallpaper setting.';
  end if;

  if p_group = 'chat' and p_key = 'fontSize'
    and (jsonb_typeof(p_value) <> 'string' or p_value #>> '{}' not in ('small', 'medium', 'large')) then
    raise exception 'Invalid chat text size setting.';
  end if;

  insert into public.lumen_play_settings as existing (user_id, preferences)
  values (current_user_id, jsonb_build_object(p_group, jsonb_build_object(p_key, p_value)))
  on conflict (user_id) do update
  set preferences = jsonb_set(
    coalesce(existing.preferences, '{}'::jsonb),
    array[p_group],
    coalesce(existing.preferences -> p_group, '{}'::jsonb) || jsonb_build_object(p_key, p_value),
    true
  ),
  updated_at = now()
  returning preferences into saved_preferences;

  return saved_preferences;
end;
$$;

revoke all on function public.save_lumen_play_preference(text, text, jsonb) from public, anon;
grant execute on function public.save_lumen_play_preference(text, text, jsonb) to authenticated;
