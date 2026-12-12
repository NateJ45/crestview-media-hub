-- A ready-made "All teams" room (2026-12-12): one Everyone room (kind 'custom', team NULL, so
-- anyone in chat reads it through the same gates as any Everyone room) for AV, Creative and
-- Worship together. After this it is an ordinary room: leaders can rename, retopic or archive it.
-- chat_rooms is not a shared table (SHARED_TABLES), so no data_version bump is needed.
INSERT OR IGNORE INTO chat_rooms (id, kind, title, team, created_by, created_at, topic)
VALUES ('room:allteams', 'custom', 'All teams', NULL, 'hub', '2026-12-12T00:00:00.000Z',
	'News and chat for AV, Creative and Worship together.');
