-- How many emails the hub has handed the mail service on each day of the service's own clock
-- (UTC), so the free plan's 100 a day is never passed (src/lib/server/mail.ts `reserveSend`,
-- docs/REFERENCE.md "Hub mail"). App-owned counters only: a day and a number, never who or what.
CREATE TABLE mail_sends (
	day TEXT PRIMARY KEY,
	n INTEGER NOT NULL DEFAULT 0
);
