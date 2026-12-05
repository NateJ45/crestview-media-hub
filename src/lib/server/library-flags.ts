// "Flag as out of date" on a library document (docs/REFERENCE.md "Document library"). D1 only: nothing
// goes to the Sheet and nobody is emailed. One open flag per document and person. A
// coordinator answers a document's flags together ("It is still right"), which also stamps the
// document's "Checked" date. Nothing is deleted.

const NOTE_MAX = 200;

export type FlagOutcome = { ok: boolean; message: string };

/** A person's flag on a document. A second one while theirs is open changes nothing. */
export async function flagOutOfDate(
	db: D1Database,
	docId: string,
	person: string,
	note: string,
	now = new Date().toISOString()
): Promise<FlagOutcome> {
	if (!person) return { ok: false, message: 'Sign in to flag a document.' };
	const words = note.replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX);
	const r = await db
		.prepare(
			`INSERT OR IGNORE INTO library_flags (id, doc_id, person, note, created_at)
			 VALUES (?1, ?2, ?3, ?4, ?5)`
		)
		.bind(crypto.randomUUID(), docId, person, words, now)
		.run();
	const added = (r.meta?.changes ?? 0) > 0;
	return {
		ok: true,
		message: added
			? "Thanks. It is on the leaders' list."
			: "You already flagged this one. It is on the leaders' list."
	};
}

/** Whether this person has an open flag on the document. */
export async function hasOpenFlag(db: D1Database, docId: string, person: string): Promise<boolean> {
	if (!person) return false;
	const row = await db
		.prepare(`SELECT 1 AS x FROM library_flags WHERE doc_id = ? AND person = ? AND status = 'open'`)
		.bind(docId, person)
		.first();
	return !!row;
}

export interface OpenFlag {
	docId: string;
	count: number;
	notes: string[];
	since: string;
}

/** Documents with open flags (how many flags each), for the coordinators. */
export async function openFlags(db: D1Database): Promise<OpenFlag[]> {
	const { results } = await db
		.prepare(
			`SELECT doc_id AS docId, MIN(created_at) AS since FROM library_flags
			 WHERE status = 'open' GROUP BY doc_id ORDER BY since`
		)
		.all<{ docId: string; since: string }>();
	const notes = await db
		.prepare(
			`SELECT doc_id AS docId, note FROM library_flags
			 WHERE status = 'open' ORDER BY created_at`
		)
		.all<{ docId: string; note: string }>();
	return results.map((r) => {
		const mine = notes.results.filter((n) => n.docId === r.docId);
		return {
			docId: r.docId,
			since: r.since,
			count: mine.length,
			notes: mine.map((n) => n.note).filter(Boolean)
		};
	});
}

/** How many documents have an open flag (the "Needs you" count). */
export async function openFlagCount(db: D1Database): Promise<number> {
	const row = await db
		.prepare(`SELECT COUNT(DISTINCT doc_id) AS n FROM library_flags WHERE status = 'open'`)
		.first<{ n: number }>();
	return Number(row?.n ?? 0);
}

/** A coordinator answers every open flag on a document at once. */
export async function answerFlags(
	db: D1Database,
	docId: string,
	by: string,
	now = new Date().toISOString()
): Promise<number> {
	const r = await db
		.prepare(
			`UPDATE library_flags SET status = 'checked', decided_at = ?1, decided_by = ?2
			 WHERE doc_id = ?3 AND status = 'open'`
		)
		.bind(now, by, docId)
		.run();
	return r.meta?.changes ?? 0;
}

/** The day a coordinator last answered a flag on the document, or null. */
export async function lastChecked(db: D1Database, docId: string): Promise<string | null> {
	const row = await db
		.prepare(
			`SELECT MAX(decided_at) AS at FROM library_flags WHERE doc_id = ? AND status = 'checked'`
		)
		.bind(docId)
		.first<{ at: string | null }>();
	return row?.at ?? null;
}
