-- Private Storage bucket for sealed report PDFs (SPEC 4, TASKS Tahap 2 item 1, CLAUDE.md rule 3).
--
-- The bucket is private: no public URL works for it. No policy on storage.objects mentions
-- this bucket, so with RLS on storage.objects (enabled by Supabase) the anon and authenticated
-- roles can neither read, list, upload, update, nor delete its files. Only the service role,
-- which bypasses RLS, reads and writes them; downloads go through a server route.
--
-- PDFs are stored once at seal time and never regenerated, so the bucket accepts only PDFs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reports', 'reports', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
