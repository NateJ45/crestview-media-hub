// SQL for scripts that write a table the Workers keep in memory between requests (SHARED_TABLES in
// src/lib/server/timing.ts, docs/PERFORMANCE.md "Shared cache"). A write that does not go through
// the Worker must bump that table's data_version row too, or a running Worker keeps its old copy.
// Append `bumpSql(...)` to the SQL such a script writes, after its own statements.

/** The tables the Workers keep between requests; src/lib/server/shared-tables.spec.ts keeps it in step. */
export const SHARED_TABLES = [
	'documents',
	'people',
	'services',
	'away',
	'draft',
	'training',
	'checklists',
	'meta',
	'av_leaders',
	'av_access',
	// Places and services (catalog.ts): church settings, no person's own rows.
	'places',
	'service_types',
	'service_changes',
	'date_changes',
	'jobs',
	'type_jobs',
	// The teams' own words (teams-db.ts).
	'teams',
	'team_features',
	// Who can do a job added in the hub: the same kind of row as `training`.
	'job_marks'
];

/** One statement per table: raises its data_version counter, creating the row the first time. */
export function bumpSql(...tables) {
	return tables.map((t) => {
		if (!SHARED_TABLES.includes(t)) throw new Error(`${t} is not a shared table`);
		return `INSERT INTO data_version (name, v) VALUES ('${t}', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1;`;
	});
}
