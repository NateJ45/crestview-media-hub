-- Chat parity package 1 (2026-12-11): "Enter makes a new line" is one more of a person's own chat
-- choices (chat_prefs, written only through POST /my/chat/me). Off by default.
ALTER TABLE chat_prefs ADD COLUMN enter_new_line INTEGER NOT NULL DEFAULT 0;
