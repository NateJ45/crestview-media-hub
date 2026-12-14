-- The end of flexible services step 4 (docs/FLEXIBLE-SERVICES-PLAN.md, 2026-12-14). Who is on which
-- job has been read from `assignments` since 0222; the six job columns of av_sundays and the four
-- triggers that kept them in step go. Compared on the live tables first: 110 days, no difference.
-- The triggers go first, as they name the columns. av_draft and the `services` mirror keep theirs.
DROP TRIGGER av_sundays_slots_ai;
DROP TRIGGER av_sundays_slots_au;
DROP TRIGGER assignments_columns_ai;
DROP TRIGGER assignments_columns_au;
ALTER TABLE av_sundays DROP COLUMN trad_stream;
ALTER TABLE av_sundays DROP COLUMN trad_sound;
ALTER TABLE av_sundays DROP COLUMN trad_pro;
ALTER TABLE av_sundays DROP COLUMN trad_camera;
ALTER TABLE av_sundays DROP COLUMN cont_sound;
ALTER TABLE av_sundays DROP COLUMN cont_pro;
