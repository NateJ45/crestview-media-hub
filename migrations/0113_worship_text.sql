-- The full words of each worship document, in reading order (src/lib/worship-text.ts), kept
-- beside the items read from it so the planner's document is always on the order page, whatever
-- the item reader makes of its layout. Null when the file gave no words (a scan, an old .doc):
-- the page then shows the file itself. Filled at import and by "Read again" on /admin/worship.
ALTER TABLE worship_docs ADD COLUMN text TEXT;
