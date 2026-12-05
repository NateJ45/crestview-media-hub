-- Field cards (docs/REFERENCE.md "Field cards"): a person's ticks on the before and after lists of the
-- Photo or Video card, for one shoot they hold a live claim on. App-owned: never the Sheet,
-- never shown to anyone else. Untick archives the row; nothing is deleted. `item` is the card
-- line's permanent id.
CREATE TABLE field_card_ticks (
	id TEXT PRIMARY KEY,
	person TEXT NOT NULL,
	shoot_id TEXT NOT NULL REFERENCES shoots (id),
	job TEXT NOT NULL CHECK (job IN ('photo', 'video')),
	item TEXT NOT NULL,
	ticked_at TEXT NOT NULL,
	archived_at TEXT
);
CREATE UNIQUE INDEX field_card_ticks_live
	ON field_card_ticks (person, shoot_id, job, item) WHERE archived_at IS NULL;
