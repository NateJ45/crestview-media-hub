// The hub's own away dates in D1 (`away_dates`, migration 0126; docs/REFERENCE.md "Availability"). The
// only file that reads or writes the table. Rows are ended, never deleted. Nothing here talks
// to the rota's own record: callers save here first, send the existing action through callAction,
// then `markSheet` (the column keeps its old name).
import type { OwnReason } from '#lib/away-days.js';
import type { AwayKind, AwayRow, AwaySource, SheetState } from '#lib/away-dates.js';

interface Row {
	id: number;
	person: string;
	kind: AwayKind;
	from_date: string | null;
	to_date: string | null;
	week: number | null;
	set_by: string;
	set_at: string;
	source: AwaySource;
	sheet: SheetState;
	sheet_reason: string | null;
}

/**
 * Every column but `reason` and `reason_seen`: no reader that takes other people's rows selects them.
 * Two do: `ownReasons` for the person, and `sharedReasons` for leaders (away-reasons.ts).
 */
const COLS =
	'id, person, kind, from_date, to_date, week, set_by, set_at, source, sheet, sheet_reason';

const toRow = (r: Row): AwayRow => ({
	id: r.id,
	person: r.person,
	kind: r.kind,
	from: r.from_date,
	to: r.to_date,
	week: r.week,
	setBy: r.set_by,
	setAt: r.set_at,
	source: r.source,
	sheet: r.sheet,
	sheetReason: r.sheet_reason
});

/** Live rows, oldest first: all of them, one person's, or those that can touch a span of days. */
export async function liveAway(
	db: D1Database,
	q: { person?: string; from?: string; to?: string } = {}
): Promise<AwayRow[]> {
	// One statement for every caller, filtered here: a page asks for several spans and people in a
	// request (a person's own, the next day's, the whole window), and identical statements share
	// one read (docs/PERFORMANCE.md "Home page, 2026-12-10"). Live rows only, so the set stays small.
	const { results } = await db
		.prepare(`SELECT ${COLS} FROM away_dates WHERE ended_at IS NULL ORDER BY id`)
		.all<Row>();
	return results
		.map(toRow)
		.filter(
			(r) =>
				(q.person == null || r.person === q.person) &&
				(q.from == null || r.to == null || r.to >= q.from) &&
				(q.to == null || r.from == null || r.from <= q.to)
		);
}

/** Rows ended on or after `since` (an ISO moment), for "taken back in the hub". */
export async function endedAway(db: D1Database, since: string): Promise<AwayRow[]> {
	const { results } = await db
		.prepare(
			`SELECT ${COLS} FROM away_dates WHERE ended_at IS NOT NULL AND ended_at >= ? ORDER BY id`
		)
		.bind(since)
		.all<Row>();
	return results.map(toRow);
}

export interface NewAway {
	person: string;
	kind: AwayKind;
	from: string | null;
	to: string | null;
	week?: number | null;
	by: string;
	source: AwaySource;
	sheet?: SheetState;
	/** The person's own short note. */
	reason?: string | null;
	/** Their leaders may read it: only when the page they wrote it on said so. Else it is theirs alone. */
	leadersSee?: boolean;
}

/** The reasons a person kept beside their own live rows, by row id. Only ever for that person. */
export async function ownReasons(db: D1Database, person: string): Promise<Map<number, OwnReason>> {
	const { results } = await db
		.prepare(
			`SELECT id, reason, reason_seen FROM away_dates
			 WHERE person = ? AND ended_at IS NULL AND reason IS NOT NULL`
		)
		.bind(person)
		.all<{ id: number; reason: string; reason_seen: string | null }>();
	return new Map(
		results.map((r) => [r.id, { words: r.reason, leaders: r.reason_seen === LEADERS }])
	);
}

/** What `reason_seen` holds on a reason the person was told their leaders see. NULL is private. */
const LEADERS = 'leaders';

/**
 * Live reasons their writers were told the leaders see, touching these days. For away-reasons.ts only,
 * which decides who may ask and leaves out everyone under 18. A private reason is never read here.
 */
export async function sharedReasons(
	db: D1Database,
	q: { from: string; to: string }
): Promise<{ row: AwayRow; reason: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT ${COLS}, reason FROM away_dates
			 WHERE ended_at IS NULL AND reason IS NOT NULL AND reason_seen = '${LEADERS}'
				AND (to_date IS NULL OR to_date >= ?1) AND (from_date IS NULL OR from_date <= ?2)
			 ORDER BY id`
		)
		.bind(q.from, q.to)
		.all<Row & { reason: string }>();
	return results.map((r) => ({ row: toRow(r), reason: r.reason }));
}

/**
 * Store one row and give back its id. A single day or a standing wish the person already holds
 * is not stored twice: the live row's id comes back and `added` is false.
 */
export async function addAway(
	db: D1Database,
	n: NewAway,
	now = new Date()
): Promise<{ id: number; added: boolean }> {
	const r = await db
		.prepare(
			`INSERT INTO away_dates (person, kind, from_date, to_date, week, set_by, set_at, source, sheet, reason, reason_seen)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`
		)
		.bind(
			n.person,
			n.kind,
			n.from,
			n.to,
			n.week ?? null,
			n.by,
			now.toISOString(),
			n.source,
			n.sheet ?? 'pending',
			n.reason || null,
			n.reason && n.leadersSee ? LEADERS : null
		)
		.run();
	if (r.meta.changes) return { id: Number(r.meta.last_row_id), added: true };
	const live = await db
		.prepare(
			`SELECT id FROM away_dates WHERE ended_at IS NULL AND person = ?1 AND kind = ?2
				AND from_date IS ?3 AND week IS ?4`
		)
		.bind(n.person, n.kind, n.from, n.week ?? null)
		.first<{ id: number }>();
	return { id: live?.id ?? 0, added: false };
}

/** End live rows by id. Only rows of `person` when given (a volunteer ends only their own). */
export async function endAway(
	db: D1Database,
	ids: number[],
	by: string,
	person?: string,
	now = new Date()
): Promise<number> {
	if (!ids.length) return 0;
	const r = await db
		.prepare(
			`UPDATE away_dates SET ended_at = ?1, ended_by = ?2, reason = NULL, reason_seen = NULL WHERE ended_at IS NULL
				AND id IN (SELECT value FROM json_each(?3)) AND (?4 IS NULL OR person = ?4)`
		)
		.bind(now.toISOString(), by, JSON.stringify(ids), person ?? null)
		.run();
	return r.meta.changes ?? 0;
}

/**
 * Take days out of one live stretch or pattern: it is ended and what is left of it is stored again
 * as the same kind, with who set it, the rota's answer, the reason and who may read it kept. In one batch, and the
 * new rows are only added while the old one is still live, so two presses never leave two copies.
 */
export async function cutAway(
	db: D1Database,
	row: AwayRow,
	keep: { from: string; to: string }[],
	by: string,
	now = new Date()
): Promise<void> {
	const at = now.toISOString();
	await db.batch([
		...keep.map((k) =>
			db
				.prepare(
					`INSERT INTO away_dates
						(person, kind, from_date, to_date, week, set_by, set_at, source, sheet, sheet_at, sheet_reason, reason, reason_seen)
					 SELECT person, kind, ?2, ?3, week, set_by, set_at, source, sheet, sheet_at, sheet_reason, reason, reason_seen
					 FROM away_dates WHERE id = ?1 AND person = ?4 AND ended_at IS NULL`
				)
				.bind(row.id, k.from, k.to, row.person)
		),
		db
			.prepare(
				`UPDATE away_dates SET ended_at = ?2, ended_by = ?3, reason = NULL, reason_seen = NULL
				 WHERE id = ?1 AND person = ?4 AND ended_at IS NULL`
			)
			.bind(row.id, at, by, row.person)
	]);
}

/** Record what the rota said to the write that followed. `reason` is the script's code only. */
export async function markSheet(
	db: D1Database,
	ids: number[],
	state: SheetState,
	reason: string | null = null,
	now = new Date()
): Promise<void> {
	if (!ids.length) return;
	await db
		.prepare(
			`UPDATE away_dates SET sheet = ?1, sheet_reason = ?2, sheet_at = ?3
			 WHERE id IN (SELECT value FROM json_each(?4))`
		)
		.bind(state, reason, now.toISOString(), JSON.stringify(ids))
		.run();
}
