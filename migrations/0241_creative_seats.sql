-- One table for who is on the rota (docs/TEAMS-AS-DATA-AUDIT.md slice 6, part two, 2026-12-15):
-- Photo and Video move from `creative_slots` into `assignments`, as AV's six columns did in 0222.
-- Their keys stay `photo` and `video`. Nothing is dropped and no row is changed: every row is copied,
-- with its own time and name. The AV rota's readers leave these two keys out (av-seats-sql.ts).
INSERT INTO assignments (service_id, slot, person, version, changed_at, changed_by)
SELECT service_id, slot, person, 1, updated_at, updated_by FROM creative_slots;

-- For one release `creative_slots` is kept in step both ways, inside the database, so no write can
-- reach one side only: not the old Worker still running while a deploy lands, not a rollback, not a
-- restore of an older backup. A later migration drops these triggers and the table. Each side writes
-- only when the other holds someone else, so they cannot loop.

-- The old table to the new one.
CREATE TRIGGER creative_slots_seats_ai AFTER INSERT ON creative_slots BEGIN
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		VALUES (NEW.service_id, NEW.slot, NEW.person, NEW.updated_at, NEW.updated_by)
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by
		WHERE person IS NOT excluded.person;
END;

CREATE TRIGGER creative_slots_seats_au AFTER UPDATE OF person ON creative_slots BEGIN
	INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		VALUES (NEW.service_id, NEW.slot, NEW.person, NEW.updated_at, NEW.updated_by)
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by
		WHERE person IS NOT excluded.person;
END;

-- The new table to the old one, which also keeps the date.
CREATE TRIGGER assignments_creative_ai AFTER INSERT ON assignments
WHEN NEW.slot IN ('photo', 'video') BEGIN
	INSERT INTO creative_slots (service_id, date, slot, person, updated_at, updated_by)
		VALUES (NEW.service_id,
			ifnull((SELECT date FROM av_sundays WHERE service_id = NEW.service_id), substr(NEW.service_id, 1, 10)),
			NEW.slot, NEW.person, NEW.changed_at, NEW.changed_by)
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			updated_at = excluded.updated_at, updated_by = excluded.updated_by
		WHERE person IS NOT excluded.person;
END;

CREATE TRIGGER assignments_creative_au AFTER UPDATE OF person ON assignments
WHEN NEW.slot IN ('photo', 'video') BEGIN
	INSERT INTO creative_slots (service_id, date, slot, person, updated_at, updated_by)
		VALUES (NEW.service_id,
			ifnull((SELECT date FROM av_sundays WHERE service_id = NEW.service_id), substr(NEW.service_id, 1, 10)),
			NEW.slot, NEW.person, NEW.changed_at, NEW.changed_by)
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			updated_at = excluded.updated_at, updated_by = excluded.updated_by
		WHERE person IS NOT excluded.person;
END;
