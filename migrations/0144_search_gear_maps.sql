-- Search finds a booth map by name (docs/BOOTH-MAP-PLAN.md slice 4). Same topic mechanism as
-- migration 0045: a change to a map marks the 'gear-map' topic stale so the index refreshes it.
CREATE TRIGGER search_gear_maps_ai AFTER INSERT ON gear_maps BEGIN
	INSERT INTO search_changes (topic) VALUES ('gear-map') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_gear_maps_au AFTER UPDATE ON gear_maps BEGIN
	INSERT INTO search_changes (topic) VALUES ('gear-map') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
