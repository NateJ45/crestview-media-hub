// The kit bag (D1 `gear_loans`, migration 0143; docs/REFERENCE.md "Gear, faults and panic cards"). Photo and
// video gear only. App-owned: nothing goes to the Sheet, nobody is emailed or pushed. The person
// on a loan is ALWAYS the signed-in rota name passed in by the route, never a form field. Taking
// is ONE guarded INSERT (the item is live Creative gear and the unique partial index allows one
// open loan per item): keep it and the race test. Archive, never delete; audit rows hold ids only.
import {
	addDays,
	cleanDueOn,
	cleanKitNote,
	isKitJob,
	MAX_KIT_PER_TAKE,
	type KitLoan
} from '#lib/kit.js';
import { audit } from './db.js';
import { churchClock } from '#lib/service-status.js';

interface LoanRow {
	id: string;
	gear_id: string;
	person: string;
	shoot_id: string;
	taken_at: string;
	due_on: string;
	note: string;
	name?: string;
}

const first = (n: string) => n.split(/\s+/)[0] ?? n;

const toLoan = (r: LoanRow, viewer: string): KitLoan => ({
	id: r.id,
	gearId: r.gear_id,
	who: first(r.person),
	mine: !!viewer && r.person === viewer,
	shootId: r.shoot_id,
	takenAt: r.taken_at,
	dueOn: r.due_on,
	note: r.note
});

const COLS = 'l.id, l.gear_id, l.person, l.shoot_id, l.taken_at, l.due_on, l.note';
const OPEN = 'l.returned_at IS NULL AND l.archived_at IS NULL';

export type TakeOutcome =
	{ ok: true; id: string } | { ok: false; reason: 'missing' | 'not_kit' | 'taken' };

/** Takes one item out. `shootId` (optional) is a shoot the person holds a spot on. */
export async function takeItem(
	db: D1Database,
	gearId: string,
	person: string,
	opts: { today: string; dueOn?: string; shootId?: string; note?: string; now?: Date }
): Promise<TakeOutcome> {
	const item = await db
		.prepare(`SELECT job FROM gear WHERE id = ? AND archived_at IS NULL`)
		.bind(gearId)
		.first<{ job: string }>();
	if (!item) return { ok: false, reason: 'missing' };
	if (!isKitJob(item.job)) return { ok: false, reason: 'not_kit' };
	const id = crypto.randomUUID();
	const now = (opts.now ?? new Date()).toISOString();
	const due = cleanDueOn(opts.dueOn ?? '', opts.today);
	// One statement: the loan exists only if the item is still live Creative kit; the unique
	// index refuses a second open loan, so a race has exactly one winner.
	let r: D1Result | null = null;
	try {
		r = await db
			.prepare(
				`INSERT INTO gear_loans (id, gear_id, person, shoot_id, taken_at, due_on, note)
			 SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE
			   EXISTS (SELECT 1 FROM gear WHERE id = ?2 AND archived_at IS NULL AND job IN ('photo','video'))`
			)
			.bind(id, gearId, person, opts.shootId ?? '', now, due, cleanKitNote(opts.note ?? ''))
			.run();
	} catch {
		// The unique index said someone else holds it.
		r = null;
	}
	if (!r || !r.meta.changes) return { ok: false, reason: 'taken' };
	await audit(db, person, 'gear.take', { id: gearId, loan: id, shoot: opts.shootId ?? '' });
	return { ok: true, id };
}

export interface TakeKitResult {
	taken: string[];
	refused: { gearId: string; reason: 'missing' | 'not_kit' | 'taken' | 'shoot' }[];
}

/** "Take kit for this shoot": several items at once, due the day after the shoot. */
export async function takeKit(
	db: D1Database,
	gearIds: string[],
	person: string,
	opts: { today: string; shootId?: string; dueOn?: string; now?: Date }
): Promise<TakeKitResult> {
	const ids = [...new Set(gearIds)].slice(0, MAX_KIT_PER_TAKE);
	const out: TakeKitResult = { taken: [], refused: [] };
	let due = opts.dueOn;
	if (opts.shootId) {
		// Only a person who holds a live spot on the shoot takes kit "for" it.
		const s = await db
			.prepare(
				`SELECT s.date AS date FROM shoots s
				 JOIN shoot_claims c ON c.shoot_id = s.id AND c.archived_at IS NULL AND c.person = ?2
				 WHERE s.id = ?1 AND s.status != 'archived'`
			)
			.bind(opts.shootId, person)
			.first<{ date: string }>();
		if (!s)
			return { taken: [], refused: ids.map((gearId) => ({ gearId, reason: 'shoot' as const })) };
		due = due || (addDays(s.date, 1) >= opts.today ? addDays(s.date, 1) : undefined);
	}
	for (const gearId of ids) {
		const r = await takeItem(db, gearId, person, {
			today: opts.today,
			dueOn: due,
			shootId: opts.shootId,
			now: opts.now
		});
		if (r.ok) out.taken.push(gearId);
		else out.refused.push({ gearId, reason: r.reason });
	}
	return out;
}

export type ReturnOutcome = { ok: true } | { ok: false; reason: 'none' | 'not_yours' };

/** "Bring it back". A leader (`leader`) may close anyone's loan; everyone else only their own. */
export async function returnItem(
	db: D1Database,
	gearId: string,
	by: string,
	opts: { leader?: boolean; now?: Date } = {}
): Promise<ReturnOutcome> {
	const r = await db
		.prepare(
			`UPDATE gear_loans SET returned_at = ?1, returned_by = ?2
			 WHERE gear_id = ?3 AND returned_at IS NULL AND archived_at IS NULL
			   AND (?4 = 1 OR person = ?2)`
		)
		.bind((opts.now ?? new Date()).toISOString(), by, gearId, opts.leader ? 1 : 0)
		.run();
	if (r.meta.changes) {
		await audit(db, by, 'gear.return', { id: gearId, leader: !!opts.leader });
		return { ok: true };
	}
	const open = await db
		.prepare(`SELECT 1 AS ok FROM gear_loans l WHERE l.gear_id = ? AND ${OPEN}`)
		.bind(gearId)
		.first();
	return { ok: false, reason: open ? 'not_yours' : 'none' };
}

/** Every open loan keyed by item, first names only, for the viewer (`mine` marks their own). */
export async function openLoans(db: D1Database, viewer: string): Promise<Record<string, KitLoan>> {
	const { results } = await db
		.prepare(`SELECT ${COLS} FROM gear_loans l WHERE ${OPEN}`)
		.all<LoanRow>();
	return Object.fromEntries(results.map((r) => [r.gear_id, toLoan(r, viewer)]));
}

export async function openLoanFor(
	db: D1Database,
	gearId: string,
	viewer: string
): Promise<KitLoan | null> {
	const r = await db
		.prepare(`SELECT ${COLS} FROM gear_loans l WHERE l.gear_id = ? AND ${OPEN}`)
		.bind(gearId)
		.first<LoanRow>();
	return r ? toLoan(r, viewer) : null;
}

export interface KitLine extends KitLoan {
	name: string;
}

/** The person's own open loans ("What I have"), soonest due first. */
export async function myKit(db: D1Database, person: string): Promise<KitLine[]> {
	if (!person) return [];
	const { results } = await db
		.prepare(
			`SELECT ${COLS}, g.name AS name FROM gear_loans l JOIN gear g ON g.id = l.gear_id
			 WHERE ${OPEN} AND l.person = ? ORDER BY l.due_on, g.name COLLATE NOCASE`
		)
		.bind(person)
		.all<LoanRow>();
	return results.map((r) => ({ ...toLoan(r, person), name: r.name ?? '' }));
}

/** Everything out, for a leader (`gear.manage`), soonest due first. */
export async function allKitOut(db: D1Database, viewer: string): Promise<KitLine[]> {
	const { results } = await db
		.prepare(
			`SELECT ${COLS}, g.name AS name FROM gear_loans l JOIN gear g ON g.id = l.gear_id
			 WHERE ${OPEN} ORDER BY l.due_on, g.name COLLATE NOCASE`
		)
		.all<LoanRow>();
	return results.map((r) => ({ ...toLoan(r, viewer), name: r.name ?? '' }));
}

/** Items a person may pick for "Take kit": live Creative gear that is not out. */
export async function kitShelf(
	db: D1Database
): Promise<{ id: string; name: string; job: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT g.id, g.name, g.job FROM gear g
			 WHERE g.archived_at IS NULL AND g.job IN ('photo','video')
			   AND NOT EXISTS (SELECT 1 FROM gear_loans l WHERE l.gear_id = g.id AND ${OPEN})
			 ORDER BY g.job, g.name COLLATE NOCASE`
		)
		.all<{ id: string; name: string; job: string }>();
	return results;
}

/** Everything the "What I have" block on the shoot board needs, in one go. */
export async function kitBoard(db: D1Database, person: string, leader: boolean) {
	const [mine, shelf, everything] = await Promise.all([
		myKit(db, person),
		kitShelf(db),
		leader ? allKitOut(db, person) : Promise.resolve([] as KitLine[])
	]);
	return { mine, shelf, everything };
}

/**
 * The people who still hold an open loan taken for a shoot: tied to it (`shoot_id`) or taken on
 * its day. Read only, rota names (the shoot reminders match them to claims). Nothing about the
 * gear leaves this function.
 */
export async function kitHolders(
	db: D1Database,
	shootId: string,
	date: string
): Promise<Set<string>> {
	// taken_at is UTC; "its day" is the church's day, so read a day either side and judge each loan
	// on the church clock (an evening loan is already the next day in UTC).
	const { results } = await db
		.prepare(
			`SELECT l.person, l.shoot_id, l.taken_at FROM gear_loans l
			 WHERE ${OPEN} AND (l.shoot_id = ?1 OR substr(l.taken_at, 1, 10) BETWEEN date(?2, '-1 day') AND date(?2, '+1 day'))`
		)
		.bind(shootId, date)
		.all<{ person: string; shoot_id: string | null; taken_at: string }>();
	return new Set(
		results
			.filter((r) => r.shoot_id === shootId || churchClock(new Date(r.taken_at)).date === date)
			.map((r) => r.person)
	);
}
