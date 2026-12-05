-- Team chat step 4 (docs/CHAT-PLAN.md, docs/REFERENCE.md "Team chat"): search, reports and the leaders'
-- oversight view. App-owned, nothing deleted.
--
-- Search finds chat messages (docs/SEARCH.md "Chat messages"). Same topic mechanism as migration
-- 0045: a new message, a take-down, a hide or an unhide, and a room's title or archive change mark
-- the 'chat' topic stale so the index rebuilds the chat rows before the next search reads them.
CREATE TRIGGER search_chat_messages_ai AFTER INSERT ON chat_messages BEGIN
	INSERT INTO search_changes (topic) VALUES ('chat') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_chat_messages_au AFTER UPDATE ON chat_messages BEGIN
	INSERT INTO search_changes (topic) VALUES ('chat') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_chat_rooms_au AFTER UPDATE OF title, archived_at ON chat_rooms BEGIN
	INSERT INTO search_changes (topic) VALUES ('chat') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;

-- Reports (made in 0144): what a leader decided ('hide' or 'keep'), and the lookups the daily
-- limit and the queue use.
ALTER TABLE chat_reports ADD COLUMN outcome TEXT;
CREATE INDEX chat_reports_reporter_at ON chat_reports (reporter, at);
CREATE INDEX chat_reports_message ON chat_reports (message_id, resolved_at);
