-- Away dates picked on the month (docs/REFERENCE.md "Away dates on My Schedule"): a person may keep a
-- short reason beside their own days. It is theirs alone: only `ownReasons` (src/lib/server/away-store.ts)
-- reads it, no leader page, log, notice or email does, and ending a row clears it. Adds a column only;
-- no row is changed.
ALTER TABLE away_dates ADD COLUMN reason TEXT;
