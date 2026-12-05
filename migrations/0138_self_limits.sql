-- Per-person daily caps on things a signed-in person can do over and over (docs/REFERENCE.md "Daily caps"):
-- away stretches, push devices and the feature-use counters. `who` is a one-way hash of the
-- person key, never a name. Only today and yesterday are kept; older rows are dropped on write.
CREATE TABLE self_limits (
	day TEXT NOT NULL,
	who TEXT NOT NULL,
	kind TEXT NOT NULL,
	n INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, who, kind)
);
