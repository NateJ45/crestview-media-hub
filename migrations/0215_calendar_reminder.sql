-- "Remind me the evening before" for the personal calendar feed (flow audit package 9):
-- per person, off unless they switch it on in Settings.
ALTER TABLE calendar_feeds ADD COLUMN remind INTEGER NOT NULL DEFAULT 0;
