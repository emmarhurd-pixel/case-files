-- Build step 2: file storage for evidence (images + PDFs)
-- Run this once in the Supabase SQL Editor, after schema.sql.

-- The bucket. "public" means files are read by URL; the URLs contain
-- random ids, so they can't be guessed. In v2 (logins) this switches to
-- a private bucket with signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidence',
  'evidence',
  true,
  20971520, -- 20 MB per file
  array['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

-- Storage always has row level security on, so v1 needs rules that let
-- the app (with no login) upload, read and delete files in this bucket.
-- v2 replaces these with rules that check who is signed in.
drop policy if exists "v1 evidence read" on storage.objects;
drop policy if exists "v1 evidence upload" on storage.objects;
drop policy if exists "v1 evidence delete" on storage.objects;

create policy "v1 evidence read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'evidence');

create policy "v1 evidence upload" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'evidence');

create policy "v1 evidence delete" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'evidence');
