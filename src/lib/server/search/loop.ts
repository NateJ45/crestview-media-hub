// The misses loop (docs/SEARCH.md "Learning from misses"): searches that opened nothing,
// grouped by their stemmed words, and what a coordinator did about them. WORDS AND COUNTS
// ONLY: nobody is ever stored, Roster names are dropped, and a result that is a person or a
// Sunday is counted without saying which.
import { addDays } from '#lib/search/dates.js';
import { normalise } from '#lib/search/text.js';
import { cleanMiss, rosterNameWords } from '../search-misses.js';

export const LOOP_DAYS = 14;
/** A miss this many devices met in the window asks for a coordinator ("Needs you"). */
export const NEEDS_YOU = 3;
const LOW_SEARCHES = 3;
const LOW_RATE = 0.25;

/** Count a search that found something, and the result opened from it (if one was). */
export async function recordSearch(
	db: D1Database,
	input: { q: unknown; opened?: unknown },
	day: string
): Promise<boolean> {
	if (typeof input.q !== 'string') return false;
	const words = cleanMiss(input.q, await rosterNameWords(db));
	if (!words) return false;
	let target: string | null = null;
	if (typeof input.opened === 'string' && input.opened) {
		const row = await db
			.prepare(`SELECT kind FROM search_units WHERE uid = ?1`)
			.bind(input.opened)
			.first<{ kind: string }>();
		if (row)
			target =
				row.kind === 'person' || row.kind === 'sunday' || row.kind === 'chat' ? '' : input.opened;
		else target = '';
	}
	const stmts = [
		db
			.prepare(
				`INSERT INTO search_stats (day, words, searches, opens) VALUES (?1, ?2, 1, ?3)
				 ON CONFLICT (day, words) DO UPDATE SET searches = searches + 1, opens = opens + ?3`
			)
			.bind(day, words, target === null ? 0 : 1)
	];
	if (target !== null)
		stmts.push(
			db
				.prepare(
					`INSERT INTO search_opens (day, words, target, n) VALUES (?1, ?2, ?3, 1)
					 ON CONFLICT (day, words, target) DO UPDATE SET n = n + 1`
				)
				.bind(day, words, target)
		);
	await db.batch(stmts);
	return true;
}

export interface Miss {
	/** The stemmed, sorted words: what the actions are about. */
	norm: string;
	/** The most searched way of saying it. */
	words: string;
	/** Searches that found nothing. */
	none: number;
	/** Devices that met it for the first time in the window. */
	devices: number;
	/** Searches that found something but opened nothing. */
	unopened: number;
	last: string;
}

export async function missList(db: D1Database, today: string, limit = 40): Promise<Miss[]> {
	const from = addDays(today, 1 - LOOP_DAYS);
	const [none, low, done] = await Promise.all([
		db
			.prepare(
				`SELECT words, SUM(n) AS n, SUM(devices) AS devices, MAX(day) AS last
				 FROM search_misses WHERE day >= ?1 GROUP BY words`
			)
			.bind(from)
			.all<{ words: string; n: number; devices: number; last: string }>(),
		db
			.prepare(
				`SELECT words, SUM(searches) AS searches, SUM(opens) AS opens, MAX(day) AS last
				 FROM search_stats WHERE day >= ?1 GROUP BY words`
			)
			.bind(from)
			.all<{ words: string; searches: number; opens: number; last: string }>(),
		db.prepare(`SELECT norm FROM search_miss_done`).all<{ norm: string }>()
	]);
	const handled = new Set(done.results.map((r) => r.norm));
	const groups = new Map<string, Miss & { top: number }>();
	const group = (words: string, n: number, last: string) => {
		const norm = normalise(words);
		if (!norm || handled.has(norm)) return null;
		let g = groups.get(norm);
		if (!g) {
			g = { norm, words, none: 0, devices: 0, unopened: 0, last, top: n };
			groups.set(norm, g);
		} else if (n > g.top) {
			g.top = n;
			g.words = words;
		}
		if (last > g.last) g.last = last;
		return g;
	};
	for (const r of none.results) {
		const g = group(r.words, r.n, r.last);
		if (g) {
			g.none += r.n;
			g.devices += r.devices;
		}
	}
	// "Low click" is judged on the whole group, so add up first.
	const clicks = new Map<string, { searches: number; opens: number }>();
	for (const r of low.results) {
		const norm = normalise(r.words);
		const c = clicks.get(norm) ?? { searches: 0, opens: 0 };
		c.searches += r.searches;
		c.opens += r.opens;
		clicks.set(norm, c);
	}
	for (const r of low.results) {
		const c = clicks.get(normalise(r.words))!;
		if (c.searches < LOW_SEARCHES || c.opens >= c.searches * LOW_RATE) continue;
		const g = group(r.words, r.searches, r.last);
		if (g) g.unopened = c.searches - c.opens;
	}
	return [...groups.values()]
		.sort((a, b) => b.devices - a.devices || b.none + b.unopened - (a.none + a.unopened))
		.slice(0, limit)
		.map(({ top: _top, ...g }) => g);
}

/** Misses that repeat enough to put on the coordinators' "Needs you" list. */
export async function repeatedMisses(db: D1Database, today: string): Promise<Miss[]> {
	return (await missList(db, today)).filter((m) => m.devices >= NEEDS_YOU);
}

export type MissAnswer = 'pin' | 'word' | 'guide' | 'ignore';

export async function handleMiss(
	db: D1Database,
	input: { norm: string; how: MissAnswer; ref?: string; by: string },
	now = new Date()
): Promise<boolean> {
	const norm = normalise(input.norm);
	if (!norm) return false;
	await db
		.prepare(
			`INSERT INTO search_miss_done (norm, how, ref, done_by, done_at) VALUES (?1, ?2, ?3, ?4, ?5)
			 ON CONFLICT (norm) DO UPDATE SET how = ?2, ref = ?3, done_by = ?4, done_at = ?5`
		)
		.bind(norm, input.how, input.ref ?? '', input.by, now.toISOString())
		.run();
	return true;
}
