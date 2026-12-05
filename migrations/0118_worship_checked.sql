-- "Looks right" on a worship document (src/lib/server/worship-watch.ts, docs/REFERENCE.md "Worship
-- documents"): a coordinator has looked at how a file read (read by AI, lines left out, no run
-- of service) and the early warning about it can rest. Cleared whenever the file is read again,
-- moved or replaced, since what was checked is then gone. worship_docs is app-owned: nothing
-- here goes to the Sheet.
ALTER TABLE worship_docs ADD COLUMN checked_at TEXT;
ALTER TABLE worship_docs ADD COLUMN checked_by TEXT;
