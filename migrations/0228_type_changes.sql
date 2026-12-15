-- Changing a service type (flexible services step 7, part 2): "this date only" or "this and every
-- later date". Additions only.

-- A service type's time, place or job number from a date on. `field` is 'time', 'place' or
-- 'job:<job key>'. A job's first change also keeps the old number with from_date '', so earlier
-- dates still know what was usual then.
CREATE TABLE service_changes (
	type TEXT NOT NULL,
	field TEXT NOT NULL,
	from_date TEXT NOT NULL,
	value TEXT NOT NULL,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	PRIMARY KEY (type, field, from_date)
);

-- One date's own time or place. A date's own job numbers are its seats, so they need no row here.
CREATE TABLE date_changes (
	on_date TEXT NOT NULL,
	type TEXT NOT NULL,
	field TEXT NOT NULL,
	value TEXT NOT NULL,
	changed_at TEXT NOT NULL,
	changed_by TEXT NOT NULL,
	PRIMARY KEY (on_date, type, field)
);
