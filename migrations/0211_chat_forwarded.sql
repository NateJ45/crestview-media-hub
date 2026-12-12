-- Chat parity package 2 (2026-12-11): a forwarded message is a snapshot that remembers where it
-- came from (who wrote it, which room, when) as JSON, so it can be drawn with a "Forwarded" label.
-- Written only by the forward door (server/chat-hub.ts); read through viewMessage.
ALTER TABLE chat_messages ADD COLUMN fwd TEXT;
