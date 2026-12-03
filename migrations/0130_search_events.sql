-- Search (docs/SEARCH.md): the events rota (migration 0128) joins the index. Any change to an
-- event, its roles or who holds a place bumps the 'events' topic, so the indexer rebuilds.
CREATE TRIGGER search_events_ai AFTER INSERT ON events BEGIN
	INSERT INTO search_changes (topic) VALUES ('events') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_events_au AFTER UPDATE ON events BEGIN
	INSERT INTO search_changes (topic) VALUES ('events') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_event_roles_ai AFTER INSERT ON event_roles BEGIN
	INSERT INTO search_changes (topic) VALUES ('events') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_event_roles_au AFTER UPDATE ON event_roles BEGIN
	INSERT INTO search_changes (topic) VALUES ('events') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_event_places_ai AFTER INSERT ON event_assignments BEGIN
	INSERT INTO search_changes (topic) VALUES ('events') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_event_places_au AFTER UPDATE ON event_assignments BEGIN
	INSERT INTO search_changes (topic) VALUES ('events') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
