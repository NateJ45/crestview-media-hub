// Searches that found nothing (table search_misses, migrations/0024), so editors can see what
// guides are missing on /admin/report. WORDS AND COUNTS ONLY: the caller is never stored, and
// any word that is part of a name on the Roster is dropped before saving, so a search for a
// person can never land in the report.
import { listPeople } from './db.js';
import { queryWords } from '#lib/search/rank.js';
import { firstToday } from './search/report-limits.js';

const MAX_WORDS = 6;
const MAX_LETTERS = 60;
/** The report lists this many, most searched first. */
export const MISSES_SHOWN = 15;

/**
 * The words to store for a query: folded, no names, no numbers alone (dates, phone-like
 * strings), no one-letter words. '' when nothing is left.
 */
export function cleanMiss(query: string, names: Set<string>): string {
	const kept = queryWords(query.slice(0, 200)).filter(
		(w) => w.length >= 2 && !/^\d+$/.test(w) && !names.has(w)
	);
	return kept.slice(0, MAX_WORDS).join(' ').slice(0, MAX_LETTERS).trim();
}

/** Every word of every rota name and full name on the Roster, folded. */
export async function rosterNameWords(db: D1Database): Promise<Set<string>> {
	const people = await listPeople(db);
	const out = new Set<string>();
	for (const p of people) for (const w of queryWords(`${p.rota} ${p.full}`)) out.add(w);
	return out;
}

/**
 * Count one miss for today. Returns false (stores nothing) when no word is left. `person` is
 * the searcher's person key, never stored: it only decides, on the server, whether this is
 * their first report of these words today (the "devices" count, report-limits.ts).
 */
export async function recordMiss(
	db: D1Database,
	query: unknown,
	day: string,
	person: string | null = null
): Promise<boolean> {
	if (typeof query !== 'string') return false;
	const words = cleanMiss(query, await rosterNameWords(db));
	if (!words) return false;
	const first = await firstToday(db, 'miss', person, words);
	await db
		.prepare(
			`INSERT INTO search_misses (day, words, n, devices) VALUES (?1, ?2, 1, ?3)
			 ON CONFLICT (day, words) DO UPDATE SET n = n + 1, devices = devices + ?3`
		)
		.bind(day, words, first ? 1 : 0)
		.run();
	return true;
}

export interface MissRow {
	words: string;
	n: number;
	/** The newest day it was searched. */
	last: string;
}

/** The most searched words with no result since `from` (inclusive). */
export async function topMisses(
	db: D1Database,
	from: string,
	limit = MISSES_SHOWN
): Promise<MissRow[]> {
	const { results } = await db
		.prepare(
			`SELECT words, SUM(n) AS n, MAX(day) AS last FROM search_misses WHERE day >= ?
			 GROUP BY words ORDER BY n DESC, last DESC LIMIT ?`
		)
		.bind(from, limit)
		.all<MissRow>();
	return results;
}
