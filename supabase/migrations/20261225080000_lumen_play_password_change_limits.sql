create table if not exists public.lumen_play_password_change_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  changes_used integer not null default 0 check (changes_used between 0 and 2),
  locked_until timestamptz,
  pending_token uuid,
  pending_previous_count integer,
  pending_previous_locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.lumen_play_password_change_limits enable row level security;
revoke all on public.lumen_play_password_change_limits from public, anon, authenticated;
grant all on public.lumen_play_password_change_limits to service_role;

create or replace function public.reserve_lumen_play_password_change(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.lumen_play_password_change_limits%rowtype;
  v_token uuid;
  v_previous_count integer;
  v_previous_locked_until timestamptz;
begin
  insert into public.lumen_play_password_change_limits(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  select * into v_row
  from public.lumen_play_password_change_limits
  where user_id = p_user_id
  for update;

  if v_row.pending_token is not null then
    return jsonb_build_object('status', 'busy');
  end if;

  v_previous_count := v_row.changes_used;
  v_previous_locked_until := v_row.locked_until;

  if v_row.locked_until is not null and v_row.locked_until > now() then
    return jsonb_build_object('status', 'locked', 'locked_until', v_row.locked_until);
  end if;

  if v_row.locked_until is not null and v_row.locked_until <= now() then
    v_previous_count := 0;
    v_previous_locked_until := null;
  end if;

  if v_previous_count >= 2 then
    return jsonb_build_object('status', 'locked', 'locked_until', coalesce(v_row.locked_until, now() + interval '2 months'));
  end if;

  v_token := gen_random_uuid();

  update public.lumen_play_password_change_limits
  set changes_used = v_previous_count + 1,
      locked_until = case when v_previous_count + 1 = 2 then now() + interval '2 months' else null end,
      pending_token = v_token,
      pending_previous_count = v_previous_count,
      pending_previous_locked_until = v_previous_locked_until,
      updated_at = now()
  where user_id = p_user_id;

  return jsonb_build_object(
    'status', 'reserved',
    'token', v_token,
    'changes_used', v_previous_count + 1,
    'locked_until', case when v_previous_count + 1 = 2 then now() + interval '2 months' else null end
  );
end;
$$;

create or replace function public.finalize_lumen_play_password_change(p_user_id uuid, p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.lumen_play_password_change_limits
  set pending_token = null,
      pending_previous_count = null,
      pending_previous_locked_until = null,
      updated_at = now()
  where user_id = p_user_id and pending_token = p_token;
  return found;
end;
$$;

create or replace function public.rollback_lumen_play_password_change(p_user_id uuid, p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.lumen_play_password_change_limits
  set changes_used = pending_previous_count,
      locked_until = pending_previous_locked_until,
      pending_token = null,
      pending_previous_count = null,
      pending_previous_locked_until = null,
      updated_at = now()
  where user_id = p_user_id and pending_token = p_token;
  return found;
end;
$$;

revoke all on function public.reserve_lumen_play_password_change(uuid) from public, anon, authenticated;
revoke all on function public.finalize_lumen_play_password_change(uuid, uuid) from public, anon, authenticated;
revoke all on function public.rollback_lumen_play_password_change(uuid, uuid) from public, anon, authenticated;
grant execute on function public.reserve_lumen_play_password_change(uuid) to service_role;
grant execute on function public.finalize_lumen_play_password_change(uuid, uuid) to service_role;
grant execute on function public.rollback_lumen_play_password_change(uuid, uuid) to service_role;
