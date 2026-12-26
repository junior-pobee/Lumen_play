alter table public.official_announcements
  add column if not exists image_path text;

alter table public.official_announcements
  alter column body set default '';

alter table public.official_announcements
  drop constraint if exists official_announcements_body_check;

alter table public.official_announcements
  add constraint official_announcements_body_check
  check (char_length(body) <= 3000);

create table if not exists public.official_announcement_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  announcement_id uuid not null references public.official_announcements(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, announcement_id)
);

alter table public.official_announcement_reads enable row level security;

drop policy if exists "Users read their official announcement receipts" on public.official_announcement_reads;
create policy "Users read their official announcement receipts"
  on public.official_announcement_reads
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users acknowledge their official announcements" on public.official_announcement_reads;
create policy "Users acknowledge their official announcements"
  on public.official_announcement_reads
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('official-announcements', 'official-announcements', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Official announcement images are publicly viewable" on storage.objects;
create policy "Official announcement images are publicly viewable"
  on storage.objects
  for select
  to public
  using (bucket_id = 'official-announcements');

drop policy if exists "Only the Lumen Play administrator uploads announcement images" on storage.objects;
create policy "Only the Lumen Play administrator uploads announcement images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'official-announcements'
    and (select auth.jwt() ->> 'email') = 'emmanuelpobee112@gmail.com'
  );

alter publication supabase_realtime add table public.official_announcement_reads;