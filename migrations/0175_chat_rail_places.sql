-- The chat rail's own choices (docs/REFERENCE.md "Team chat", DESIGN.md "Context menus"): a person
-- pins a room to the top of their own rail, or hides a direct message from their list until
-- someone says something in it. Their own view only, kept beside their level and mute; nothing
-- is left, archived or deleted. Only src/lib/server/chat.ts touches this table.
ALTER TABLE chat_room_prefs ADD COLUMN pinned_at TEXT;
-- The room's newest message id when it was hidden: a newer message brings it back.
ALTER TABLE chat_room_prefs ADD COLUMN hidden_after INTEGER;
