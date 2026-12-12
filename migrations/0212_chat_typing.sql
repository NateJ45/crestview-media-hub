-- Chat parity package 3 (2026-12-11): the typing indicator. One person types in one room at a
-- time, so the heartbeat row of chat_presence holds the room and the moment of the last key
-- ("typing_at", an ISO time). Never shown as a time: the hub answers with first names only, for
-- the people the asker may already see in that room, and only while the moment is a few seconds old.
ALTER TABLE chat_presence ADD COLUMN typing_room TEXT;
ALTER TABLE chat_presence ADD COLUMN typing_at TEXT;
