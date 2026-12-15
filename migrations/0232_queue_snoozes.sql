-- "Remind me later" on a Needs you row (docs/CALMER-HUB-TAKE.md decision 6, build step 3). One row
-- is one leader's snooze of one row: `item_id` is the queue row's id (admin-queue.ts QueueItem.id),
-- `until_date` the day it comes back (hidden while today is before it, never past the date the row
-- is about). Per leader: another leader still sees the row. Expired rows are ignored and pruned on
-- the next snooze; nothing is deleted from the work itself.
CREATE TABLE queue_snoozes (
	person TEXT NOT NULL,
	item_id TEXT NOT NULL,
	until_date TEXT NOT NULL,
	created_at TEXT NOT NULL,
	PRIMARY KEY (person, item_id)
);
