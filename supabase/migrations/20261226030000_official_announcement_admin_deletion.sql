drop policy if exists "Only Lumen Play administrator can delete announcements" on public.official_announcements;
create policy "Only Lumen Play administrator can delete announcements"
on public.official_announcements
for delete
to authenticated
using (
  (select auth.jwt() ->> 'email') = 'emmanuelpobee112@gmail.com'
);

drop policy if exists "Only Lumen Play administrator can delete announcement images" on storage.objects;
create policy "Only Lumen Play administrator can delete announcement images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'official-announcements'
  and (select auth.jwt() ->> 'email') = 'emmanuelpobee112@gmail.com'
);