create table public.creator_notification_clears (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cleared_at timestamptz not null default now()
);
alter table public.creator_notification_clears enable row level security;
revoke all on table public.creator_notification_clears from anon, authenticated;
grant select, insert, update on table public.creator_notification_clears to authenticated;
create policy "Users can read their own notification clear marker"
on public.creator_notification_clears for select
to authenticated
using ((select auth.uid()) = user_id);
create policy "Users can create their own notification clear marker"
on public.creator_notification_clears for insert
to authenticated
with check ((select auth.uid()) = user_id);
create policy "Users can update their own notification clear marker"
on public.creator_notification_clears for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);