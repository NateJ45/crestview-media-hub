-- `creative_slots` keeps a date beside each seat. The two triggers of 0241 that fill it fell back to
-- the first ten characters of the service id when the service had no `av_sundays` row, and an id is
-- not always a date (a repeat service is `rep` and hex). The date now comes only from a table that
-- holds it: the day, then the rota mirror, then the seat's own row here. With no real date, nothing
-- is written to the old table. No row is changed by this migration.
DROP TRIGGER IF EXISTS assignments_creative_ai;
DROP TRIGGER IF EXISTS assignments_creative_au;

CREATE TRIGGER IF NOT EXISTS assignments_creative_ai AFTER INSERT ON assignments
WHEN NEW.slot IN ('photo', 'video') BEGIN
	INSERT INTO creative_slots (service_id, date, slot, person, updated_at, updated_by)
		SELECT NEW.service_id, found.date, NEW.slot, NEW.person, NEW.changed_at, NEW.changed_by
		FROM (SELECT coalesce(
			(SELECT date FROM av_sundays WHERE service_id = NEW.service_id),
			(SELECT date FROM services WHERE id = NEW.service_id),
			(SELECT date FROM creative_slots WHERE service_id = NEW.service_id AND slot = NEW.slot)
		) AS date) AS found
		WHERE found.date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			updated_at = excluded.updated_at, updated_by = excluded.updated_by
		WHERE person IS NOT excluded.person;
END;

CREATE TRIGGER IF NOT EXISTS assignments_creative_au AFTER UPDATE OF person ON assignments
WHEN NEW.slot IN ('photo', 'video') BEGIN
	INSERT INTO creative_slots (service_id, date, slot, person, updated_at, updated_by)
		SELECT NEW.service_id, found.date, NEW.slot, NEW.person, NEW.changed_at, NEW.changed_by
		FROM (SELECT coalesce(
			(SELECT date FROM av_sundays WHERE service_id = NEW.service_id),
			(SELECT date FROM services WHERE id = NEW.service_id),
			(SELECT date FROM creative_slots WHERE service_id = NEW.service_id AND slot = NEW.slot)
		) AS date) AS found
		WHERE found.date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
		ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			updated_at = excluded.updated_at, updated_by = excluded.updated_by
		WHERE person IS NOT excluded.person;
END;
