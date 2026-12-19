-- Reasons and answers (docs/REFERENCE.md "Away dates on My Schedule", "Recorded answers"). Only adds
-- columns that may be empty, so the code that is live while this runs still works; no row is changed.
--
-- Who may read the reason beside a day away: 'leaders', or NULL for the person alone. Every reason
-- already stored was written under "Only you see this", so it stays NULL for good, and so does one
-- sent by a page that still showed those words (src/lib/server/away-month.ts asks for the new page's own
-- mark). Nothing ever sets it on a row that is already there.
ALTER TABLE away_dates ADD COLUMN reason_seen TEXT;

-- "I can't make it" on a band or choir date: a reason for the worship leaders, and who the person
-- thinks could do it instead (asked once by email, never put on).
ALTER TABLE band_declines ADD COLUMN reason TEXT;
ALTER TABLE band_declines ADD COLUMN suggested TEXT;
ALTER TABLE choir_sundays ADD COLUMN reason TEXT;
ALTER TABLE choir_sundays ADD COLUMN suggested TEXT;

-- The leader who recorded an answer somebody gave them, NULL when the person answered themselves.
ALTER TABLE confirmations ADD COLUMN recorded_by TEXT;
ALTER TABLE declines ADD COLUMN recorded_by TEXT;
ALTER TABLE band_confirmations ADD COLUMN recorded_by TEXT;
ALTER TABLE band_declines ADD COLUMN recorded_by TEXT;
ALTER TABLE choir_sundays ADD COLUMN recorded_by TEXT;
-- What a leader's recording replaced, kept beside it for Undo (JSON): the person's own yes on the
-- rota, or their choir answer. Empty again as soon as the person answers.
ALTER TABLE choir_sundays ADD COLUMN replaced TEXT;
ALTER TABLE confirmations ADD COLUMN replaced TEXT;
ALTER TABLE declines ADD COLUMN replaced TEXT;
