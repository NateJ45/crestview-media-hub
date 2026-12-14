-- Flexible services step 4 (docs/FLEXIBLE-SERVICES-PLAN.md, docs/REFERENCE.md "AV rota in the
-- hub", 2026-12-14). Who is on which job moves from the six job columns of av_sundays to one row per
-- job per service. The day row stays (date, note, Standby, Learning, Away, place), and `slot` is the
-- permanent id of one seat: the six old keys (tradStream ... contPro), later `<type>:<job>:<seat>`.
-- `person` is a rota name, '' (someone is needed) or '—' (not needed), as the columns held.
-- No CHECK on `slot`: step 5 adds keys. ON CONFLICT REPLACE lets a restore from a backup put a row
-- back over the one the av_sundays trigger below has just made.
CREATE TABLE assignments (
	service_id TEXT NOT NULL,
	slot TEXT NOT NULL,
	person TEXT NOT NULL DEFAULT '',
	version INTEGER NOT NULL DEFAULT 1,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	PRIMARY KEY (service_id, slot) ON CONFLICT REPLACE
);

INSERT INTO assignments (service_id, slot, person, version, changed_at, changed_by)
SELECT service_id, 'tradStream', trad_stream, 1, changed_at, changed_by FROM av_sundays;
INSERT INTO assignments (service_id, slot, person, version, changed_at, changed_by)
SELECT service_id, 'tradSound', trad_sound, 1, changed_at, changed_by FROM av_sundays;
INSERT INTO assignments (service_id, slot, person, version, changed_at, changed_by)
SELECT service_id, 'tradPro', trad_pro, 1, changed_at, changed_by FROM av_sundays;
INSERT INTO assignments (service_id, slot, person, version, changed_at, changed_by)
SELECT service_id, 'tradCamera', trad_camera, 1, changed_at, changed_by FROM av_sundays;
INSERT INTO assignments (service_id, slot, person, version, changed_at, changed_by)
SELECT service_id, 'contSound', cont_sound, 1, changed_at, changed_by FROM av_sundays;
INSERT INTO assignments (service_id, slot, person, version, changed_at, changed_by)
SELECT service_id, 'contPro', cont_pro, 1, changed_at, changed_by FROM av_sundays;

-- For one release the six columns are kept in step both ways, inside the database, so no write can
-- reach one side only: not the old Worker still running while a deploy lands, not a rollback, not a
-- restore of a backup taken before this table. The next release drops these triggers and the
-- columns. Each side writes only when the other differs, so they cannot loop.

-- Columns to rows.
CREATE TRIGGER av_sundays_slots_ai AFTER INSERT ON av_sundays BEGIN
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		VALUES (NEW.service_id, 'tradStream', NEW.trad_stream, NEW.changed_at, NEW.changed_by);
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		VALUES (NEW.service_id, 'tradSound', NEW.trad_sound, NEW.changed_at, NEW.changed_by);
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		VALUES (NEW.service_id, 'tradPro', NEW.trad_pro, NEW.changed_at, NEW.changed_by);
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		VALUES (NEW.service_id, 'tradCamera', NEW.trad_camera, NEW.changed_at, NEW.changed_by);
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		VALUES (NEW.service_id, 'contSound', NEW.cont_sound, NEW.changed_at, NEW.changed_by);
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		VALUES (NEW.service_id, 'contPro', NEW.cont_pro, NEW.changed_at, NEW.changed_by);
END;

CREATE TRIGGER av_sundays_slots_au
AFTER UPDATE OF trad_stream, trad_sound, trad_pro, trad_camera, cont_sound, cont_pro ON av_sundays
BEGIN
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		SELECT NEW.service_id, 'tradStream', NEW.trad_stream, NEW.changed_at, NEW.changed_by
		WHERE NEW.trad_stream IS NOT OLD.trad_stream
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by
		WHERE person IS NOT excluded.person;
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		SELECT NEW.service_id, 'tradSound', NEW.trad_sound, NEW.changed_at, NEW.changed_by
		WHERE NEW.trad_sound IS NOT OLD.trad_sound
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by
		WHERE person IS NOT excluded.person;
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		SELECT NEW.service_id, 'tradPro', NEW.trad_pro, NEW.changed_at, NEW.changed_by
		WHERE NEW.trad_pro IS NOT OLD.trad_pro
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by
		WHERE person IS NOT excluded.person;
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		SELECT NEW.service_id, 'tradCamera', NEW.trad_camera, NEW.changed_at, NEW.changed_by
		WHERE NEW.trad_camera IS NOT OLD.trad_camera
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by
		WHERE person IS NOT excluded.person;
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		SELECT NEW.service_id, 'contSound', NEW.cont_sound, NEW.changed_at, NEW.changed_by
		WHERE NEW.cont_sound IS NOT OLD.cont_sound
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by
		WHERE person IS NOT excluded.person;
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		SELECT NEW.service_id, 'contPro', NEW.cont_pro, NEW.changed_at, NEW.changed_by
		WHERE NEW.cont_pro IS NOT OLD.cont_pro
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by
		WHERE person IS NOT excluded.person;
END;

-- Rows to columns.
CREATE TRIGGER assignments_columns_ai AFTER INSERT ON assignments BEGIN
	UPDATE av_sundays SET trad_stream = NEW.person
		WHERE NEW.slot = 'tradStream' AND service_id = NEW.service_id AND trad_stream IS NOT NEW.person;
	UPDATE av_sundays SET trad_sound = NEW.person
		WHERE NEW.slot = 'tradSound' AND service_id = NEW.service_id AND trad_sound IS NOT NEW.person;
	UPDATE av_sundays SET trad_pro = NEW.person
		WHERE NEW.slot = 'tradPro' AND service_id = NEW.service_id AND trad_pro IS NOT NEW.person;
	UPDATE av_sundays SET trad_camera = NEW.person
		WHERE NEW.slot = 'tradCamera' AND service_id = NEW.service_id AND trad_camera IS NOT NEW.person;
	UPDATE av_sundays SET cont_sound = NEW.person
		WHERE NEW.slot = 'contSound' AND service_id = NEW.service_id AND cont_sound IS NOT NEW.person;
	UPDATE av_sundays SET cont_pro = NEW.person
		WHERE NEW.slot = 'contPro' AND service_id = NEW.service_id AND cont_pro IS NOT NEW.person;
END;

CREATE TRIGGER assignments_columns_au AFTER UPDATE OF person ON assignments BEGIN
	UPDATE av_sundays SET trad_stream = NEW.person
		WHERE NEW.slot = 'tradStream' AND service_id = NEW.service_id AND trad_stream IS NOT NEW.person;
	UPDATE av_sundays SET trad_sound = NEW.person
		WHERE NEW.slot = 'tradSound' AND service_id = NEW.service_id AND trad_sound IS NOT NEW.person;
	UPDATE av_sundays SET trad_pro = NEW.person
		WHERE NEW.slot = 'tradPro' AND service_id = NEW.service_id AND trad_pro IS NOT NEW.person;
	UPDATE av_sundays SET trad_camera = NEW.person
		WHERE NEW.slot = 'tradCamera' AND service_id = NEW.service_id AND trad_camera IS NOT NEW.person;
	UPDATE av_sundays SET cont_sound = NEW.person
		WHERE NEW.slot = 'contSound' AND service_id = NEW.service_id AND cont_sound IS NOT NEW.person;
	UPDATE av_sundays SET cont_pro = NEW.person
		WHERE NEW.slot = 'contPro' AND service_id = NEW.service_id AND cont_pro IS NOT NEW.person;
END;
