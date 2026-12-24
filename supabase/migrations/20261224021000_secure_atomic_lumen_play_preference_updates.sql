alter function public.save_lumen_play_preference(text, text, jsonb) security invoker;

grant insert (user_id, preferences) on public.lumen_play_settings to authenticated;
grant update (preferences, updated_at) on public.lumen_play_settings to authenticated;

revoke all on function public.save_lumen_play_preferences(jsonb) from public, anon, authenticated;