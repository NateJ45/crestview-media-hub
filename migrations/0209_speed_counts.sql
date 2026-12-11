-- How quick the hub feels on real devices (2026-12-11, docs/REFERENCE.md "Insights", docs/PERFORMANCE.md
-- "Measured on real devices"). Daily counts only: one row per day, page pattern (the route id, never
-- an address with ids in it), device class, measure, connection and time bucket. Nobody is stored:
-- no person, no session, no address. Rows older than 60 days go on the next write.
CREATE TABLE speed_counts (
	day TEXT NOT NULL,
	route TEXT NOT NULL,
	device TEXT NOT NULL,
	metric TEXT NOT NULL,
	net TEXT NOT NULL,
	bucket INTEGER NOT NULL,
	n INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, route, device, metric, net, bucket)
);
