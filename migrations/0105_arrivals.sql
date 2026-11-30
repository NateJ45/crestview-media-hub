-- "I'm here": a booth arrival check-in (docs/SWITCH.md "I'm here"). App-owned, like
-- confirmations: a sync never touches it, nothing goes to the Sheet and nobody is emailed.
-- Off unless the Worker value ARRIVALS is exactly "on".
--
-- One row per check-in. Undo marks the row (undone_at); nothing is deleted. The partial
-- unique index allows ONE live arrival per person per date, so a double tap cannot make two,
-- while an undone row stays as history and the person can check in again afterwards.
CREATE TABLE arrivals (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	-- The service day, yyyy-MM-dd, church time zone.
	date TEXT NOT NULL,
	-- The rota name, as confirmations and the other app tables store it.
	person TEXT NOT NULL,
	-- ISO moment of the tap.
	checked_in_at TEXT NOT NULL,
	undone_at TEXT,
	-- button (the card) or qr (the booth code).
	source TEXT NOT NULL DEFAULT 'button'
);
CREATE UNIQUE INDEX arrivals_one_live ON arrivals (date, person) WHERE undone_at IS NULL;
CREATE INDEX arrivals_by_date ON arrivals (date);
