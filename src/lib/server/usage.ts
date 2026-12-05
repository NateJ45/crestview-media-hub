// Feature use counters for /admin/report (table usage_counts, migrations/0009). COUNTS ONLY:
// the caller is never stored, so these say whether a feature gets used, never by whom.
// The usual order (booth piece C) is the first user: a view when the page opens, and an
// interaction for each service switch, cue switch or playlist jump.
import { USAGE_KEYS, type UsageDay, type UsageKey } from '#lib/order-use.js';
import { takeSelfLimit } from './self-limits.js';

export { USAGE_KEYS, type UsageKey };

export const isUsageKey = (k: unknown): k is UsageKey =>
	typeof k === 'string' && (USAGE_KEYS as readonly string[]).includes(k);

/** Add one to today's counter for `key`. */
export async function countUse(db: D1Database, key: UsageKey, day: string): Promise<void> {
	await db
		.prepare(
			`INSERT INTO usage_counts (day, key, n) VALUES (?, ?, 1)
			 ON CONFLICT (day, key) DO UPDATE SET n = n + 1`
		)
		.bind(day, key)
		.run();
}

/**
 * What the page posts: `{ key }`. Anything else is ignored (false), so a stray or
 * hand-made request can never add a key the report does not know. One person adds at most
 * SELF_LIMITS.usage a day (self-limits.ts keeps a hash, never who).
 */
export async function recordUse(
	db: D1Database,
	body: unknown,
	day: string,
	person: string
): Promise<boolean> {
	const key = (body as { key?: unknown } | null)?.key;
	if (!isUsageKey(key)) return false;
	if (!(await takeSelfLimit(db, 'usage', person, day))) return false;
	await countUse(db, key, day);
	return true;
}

/** Stored counters from `from` (inclusive), oldest first, one entry per day that has any. */
export async function listUsage(db: D1Database, from: string): Promise<UsageDay[]> {
	const rows = await db
		.prepare(`SELECT day, key, n FROM usage_counts WHERE day >= ? ORDER BY day`)
		.bind(from)
		.all<{ day: string; key: string; n: number }>();
	const byDay = new Map<string, UsageDay>();
	for (const r of rows.results) {
		if (!isUsageKey(r.key)) continue;
		const d = byDay.get(r.day) ?? { day: r.day, counts: {} };
		d.counts[r.key] = r.n;
		byDay.set(r.day, d);
	}
	return [...byDay.values()];
}
