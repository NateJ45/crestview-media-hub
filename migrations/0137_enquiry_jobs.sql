-- The sign-up form takes several jobs (2026-12-04, docs/REFERENCE.md "Content"). jobs: every ticked job
-- key, comma separated, in form order ("sound,cam"); `job` stays the first of them, so every
-- older reader keeps working. An older row has jobs NULL and is read as its one `job`.
ALTER TABLE enquiries ADD COLUMN jobs TEXT;
