// Home base marks (table home_marks, migrations/0121; docs/TEAMS-PLAN.md "Home base"): one row
// per person and key. App-owned, never deleted. The person is always `personKey(locals)`, never
// a form field. Reading never throws (home must draw without it); writing moves a mark forward
// (`visit`) or replaces it for the same key (later steps), never backwards.

/** The keys this table holds. 4a uses `visit`, 4b `resume`; 4c adds `note` and `invite:<key>`. */
export const HOME_MARK_KEYS = ['visit', 'resume', 'resume-hide'] as const;
export type HomeMarkKey = (typeof HOME_MARK_KEYS)[number];

export const isHomeMarkKey = (v: unknown): v is HomeMarkKey =>
	HOME_MARK_KEYS.includes(v as HomeMarkKey);

export interface HomeMark {
	value: string;
	/** ISO instant the mark was last moved. */
	at: string;
}

export async function getMark(
	db: D1Database,
	person: string,
	key: HomeMarkKey
): Promise<HomeMark | null> {
	if (!person) return null;
	try {
		const r = await db
			.prepare(`SELECT value, at FROM home_marks WHERE person = ? AND key = ?`)
			.bind(person, key)
			.first<HomeMark>();
		return r ?? null;
	} catch {
		return null;
	}
}

/**
 * Move a mark forward: written only when `now` is later than the stored time, so a late,
 * repeated or out-of-order request can never take it back. Returns whether it moved.
 */
export async function moveMarkForward(
	db: D1Database,
	person: string,
	key: HomeMarkKey,
	value: string,
	now = new Date()
): Promise<boolean> {
	if (!person || !isHomeMarkKey(key)) return false;
	const r = await db
		.prepare(
			`INSERT INTO home_marks (person, key, value, at) VALUES (?, ?, ?, ?)
			 ON CONFLICT (person, key) DO UPDATE SET value = excluded.value, at = excluded.at
			 WHERE excluded.at > home_marks.at`
		)
		.bind(person, key, value.slice(0, 200), now.toISOString())
		.run();
	return !!r.meta.changes;
}

/** When the person last left home, and whether that visit had nothing new. */
export async function lastVisit(
	db: D1Database,
	person: string
): Promise<{ at: string | null; quiet: boolean }> {
	const m = await getMark(db, person, 'visit');
	return { at: m?.at ?? null, quiet: m?.value === 'quiet' };
}

/** Record leaving home. Forward only. */
export const markVisit = (db: D1Database, person: string, quiet: boolean, now = new Date()) =>
	moveMarkForward(db, person, 'visit', quiet ? 'quiet' : '', now);
