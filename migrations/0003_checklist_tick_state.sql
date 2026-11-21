-- Checklist ticks remember unticks too (ticked = 0), so ticks queued on a phone while
-- offline sync in the right order: a change only lands if it is newer than the stored one.
-- ticked_at is the time of the last change (from the phone), tick or untick.
ALTER TABLE checklist_ticks ADD COLUMN ticked INTEGER NOT NULL DEFAULT 1;
