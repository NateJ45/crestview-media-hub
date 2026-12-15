// Tour progress per person in D1 (tour_marks, migration 0075), never in the browser.
// Only ever added to. The person is always the signed-in viewer's key. Coordinators get counts
// only, never who.
import { WEEK_ITEMS } from '#lib/coordinator-week.js';
import { tours, tourKey, versionOf } from '#lib/tours/registry.js';
import type { Outcome, Seen, TourState } from '#lib/tours/types.js';

export const OUTCOMES: readonly Outcome[] = ['shown', 'finished', 'skipped', 'dismissed'];

export const isOutcome = (v: unknown): v is Outcome => (OUTCOMES as readonly unknown[]).includes(v);

interface Row {
	item: string;
	version: number;
	outcome: string;
}

export async function tourStateFor(
	db: D1Database,
	person: string,
	now = new Date()
): Promise<TourState> {
	const [marks, run] = await Promise.all([
		db
			.prepare(`SELECT item, version, outcome FROM tour_marks WHERE person = ? ORDER BY id`)
			.bind(person)
			.all<Row>(),
		db
			.prepare(`SELECT 1 AS on_air FROM live_runs WHERE state = 'live' AND ends_at > ? LIMIT 1`)
			.bind(now.toISOString())
			.first()
			.catch(() => null)
	]);
	const seen: Record<string, Seen> = {};
	let off = false;
	for (const r of marks.results) {
		if (r.item === 'switch') {
			off = r.outcome === 'off';
			continue;
		}
		if (!isOutcome(r.outcome)) continue;
		const s = seen[r.item];
		if (!s || r.version > s.version) seen[r.item] = { version: r.version, outcomes: [r.outcome] };
		else if (r.version === s.version) s.outcomes.push(r.outcome);
	}
	return { off, seen, live: !!run };
}

/** How long an account counts as brand new, for the one welcome tour. */
export const NEW_ACCOUNT_MS = 24 * 60 * 60 * 1000;

/** Was this account made within the last day? An unreadable time counts as not new. */
export function newAccount(createdAt: unknown, now = new Date()): boolean {
	const at = typeof createdAt === 'number' ? createdAt : Date.parse(String(createdAt));
	return Number.isFinite(at) && now.getTime() - at < NEW_ACCOUNT_MS;
}

/**
 * What a layout sends. If the table cannot be read, nothing is offered at all. `userId` lets a
 * person with no tour recorded be told apart as brand new: the account is read only then.
 */
export async function loadTourState(
	db: D1Database,
	person: string,
	userId?: string,
	now = new Date()
): Promise<TourState> {
	if (!person) return { off: true, seen: {}, live: false };
	try {
		const state = await tourStateFor(db, person, now);
		if (!userId || state.off || Object.keys(state.seen).length) return state;
		const row = await db
			.prepare(`SELECT createdAt FROM "user" WHERE id = ?`)
			.bind(userId)
			.first<{ createdAt: unknown }>();
		return { ...state, fresh: newAccount(row?.createdAt, now) };
	} catch (e) {
		console.error('[tours] load failed', (e as Error).message);
		return { off: true, seen: {}, live: false };
	}
}

/** Record what happened to a tour. False when it is not on the list. Repeats are no-ops. */
export async function markTour(
	db: D1Database,
	person: string,
	item: string,
	version: number,
	outcome: Outcome,
	now = new Date()
): Promise<boolean> {
	const newest = versionOf(item);
	if (!person || newest === null || !Number.isInteger(version) || version < 1 || version > newest) {
		return false;
	}
	await db
		.prepare(
			`INSERT OR IGNORE INTO tour_marks (person, item, version, outcome, at) VALUES (?, ?, ?, ?, ?)`
		)
		.bind(person, item, version, outcome, now.toISOString())
		.run();
	return true;
}

/** "Turn off tours", and back on. A new row each change; the newest counts. */
export async function setToursOff(
	db: D1Database,
	person: string,
	off: boolean,
	now = new Date()
): Promise<void> {
	if (!person) return;
	const last = await db
		.prepare(
			`SELECT outcome FROM tour_marks WHERE person = ? AND item = 'switch' ORDER BY id DESC LIMIT 1`
		)
		.bind(person)
		.first<{ outcome: string }>();
	// Already that way: nothing to add.
	if ((last?.outcome ?? 'on') === (off ? 'off' : 'on')) return;
	await db
		.prepare(
			`INSERT INTO tour_marks (person, item, version, outcome, at) VALUES (?, 'switch', 0, ?, ?)`
		)
		.bind(person, off ? 'off' : 'on', now.toISOString())
		.run();
}

export interface TourCount {
	item: string;
	name: string;
	kind: 'tour' | 'week';
	finished: number;
	skipped: number;
	notNow: number;
}

export interface TourCounts {
	items: TourCount[];
	off: number;
}

/** Numbers only: how many people finished, skipped or put away each one, and how many are off. */
export async function tourCounts(db: D1Database): Promise<TourCounts> {
	const [rows, off] = await Promise.all([
		db
			.prepare(
				`SELECT item,
				   SUM(done) AS finished,
				   SUM(CASE WHEN done = 0 AND skip = 1 THEN 1 ELSE 0 END) AS skipped,
				   SUM(CASE WHEN done = 0 AND skip = 0 AND no = 1 THEN 1 ELSE 0 END) AS notNow
				 FROM (
				   SELECT item, person,
				     MAX(outcome = 'finished') AS done,
				     MAX(outcome = 'skipped') AS skip,
				     MAX(outcome = 'dismissed') AS no
				   FROM tour_marks WHERE item <> 'switch' GROUP BY item, person
				 ) GROUP BY item`
			)
			.all<{ item: string; finished: number; skipped: number; notNow: number }>(),
		db
			.prepare(
				`SELECT COUNT(*) AS n FROM tour_marks
				 WHERE outcome = 'off'
				   AND id IN (SELECT MAX(id) FROM tour_marks WHERE item = 'switch' GROUP BY person)`
			)
			.first<{ n: number }>()
	]);
	const by = new Map(rows.results.map((r) => [r.item, r]));
	const row = (item: string, name: string, kind: TourCount['kind']): TourCount => ({
		item,
		name,
		kind,
		finished: Number(by.get(item)?.finished ?? 0),
		skipped: Number(by.get(item)?.skipped ?? 0),
		notNow: Number(by.get(item)?.notNow ?? 0)
	});
	return {
		items: [
			...tours.map((t) => row(tourKey(t.id), t.name, 'tour')),
			// Coordinator's first week: done per item, and how many put the card away.
			...WEEK_ITEMS.map((i) => row(`week:${i.id}`, i.title, 'week')),
			row('week:card', 'The card itself', 'week')
		],
		off: Number(off?.n ?? 0)
	};
}
