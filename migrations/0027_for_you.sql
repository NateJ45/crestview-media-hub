-- "For you" (/my/for-you): one in-app list of what needs this person, built from tables that
-- already exist (slot_requests, slot_offers, documents + news_seen, enquiries). App-owned: the
-- rota sync never touches it and nothing here is copied to the Sheet. Nobody is emailed.
--
-- One row per rota name. seen_at = when they last opened For you; only ever moves forward.
-- sundays = their OWN rows as they last saw them: a JSON object of Schedule row id to their
-- own part that day ("tradSound+contPro", "standby", "learning", "away"), for rows up to
-- `until`. Never anyone else's name. A difference from the live rows is "Your Sundays changed".
CREATE TABLE for_you_seen (
	rota TEXT PRIMARY KEY,
	seen_at TEXT NOT NULL,
	sundays TEXT NOT NULL DEFAULT '{}',
	until TEXT NOT NULL DEFAULT ''
);
