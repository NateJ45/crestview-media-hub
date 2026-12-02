// "Show everything" (nav_prefs, migration 0120): per person, in D1, never in the browser. The
// person is always personKey(locals). A row says the choice; no row means the role's default
// (`showEverythingDefault`). Nothing is deleted: a change updates the row. Never throws on read.
export async function getShowEverything(db: D1Database, person: string): Promise<boolean | null> {
	if (!person) return null;
	try {
		const r = await db
			.prepare(`SELECT show_everything AS v FROM nav_prefs WHERE person = ?`)
			.bind(person)
			.first<{ v: number }>();
		return r ? r.v === 1 : null;
	} catch {
		return null;
	}
}

export async function setShowEverything(
	db: D1Database,
	person: string,
	on: boolean,
	now = new Date()
): Promise<void> {
	if (!person) return;
	await db
		.prepare(
			`INSERT INTO nav_prefs (person, show_everything, updated_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT(person) DO UPDATE SET show_everything = ?2, updated_at = ?3`
		)
		.bind(person, on ? 1 : 0, now.toISOString())
		.run();
}
