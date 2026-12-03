-- Guides get Save draft and Publish (wave 2.6, decision 1).
-- The live columns (title, summary, area, jobs, symptoms, ask, body, updated_at, updated_by)
-- are what readers, search and the Academy see and are never touched by a draft.
--   unpublished: 1 = a guide that has never been published (hidden from every reader);
--     the default 0 keeps every existing guide, and every row a seed script inserts, live.
--   draft: JSON of the content fields saved but not published yet (NULL = no pending draft).
--   draft_at / draft_by: when and who saved it. The editor's stale check compares against
--     COALESCE(draft_at, updated_at).
-- Columns only: no new table.
ALTER TABLE wiki_pages ADD COLUMN unpublished INTEGER NOT NULL DEFAULT 0;
ALTER TABLE wiki_pages ADD COLUMN draft TEXT;
ALTER TABLE wiki_pages ADD COLUMN draft_at TEXT;
ALTER TABLE wiki_pages ADD COLUMN draft_by TEXT;
