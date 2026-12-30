create table if not exists public.lumen_play_updates_reads (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.lumen_play_updates_reads enable row level security;

drop policy if exists "Users can read their own Updates read state" on public.lumen_play_updates_reads;
create policy "Users can read their own Updates read state"
on public.lumen_play_updates_reads
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own Updates read state" on public.lumen_play_updates_reads;
create policy "Users can insert their own Updates read state"
on public.lumen_play_updates_reads
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own Updates read state" on public.lumen_play_updates_reads;
create policy "Users can update their own Updates read state"
on public.lumen_play_updates_reads
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

grant select, insert, update on public.lumen_play_updates_reads to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'lumen_play_updates_reads'
  ) then
    alter publication supabase_realtime add table public.lumen_play_updates_reads;
  end if;
end
$$;