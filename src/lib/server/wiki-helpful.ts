// "Did this guide help?" counts (tables wiki_helpful and wiki_helpful_seen, migrations/0011).
// COUNTS ONLY: a Yes or No adds one to that guide's number for the day. Nobody's name, email,
// session or words are stored. The guard keeps one answer per network per guide per day: it
// stores a hash of the day, the guide and the network address, never the address, and clears
// older days on the next answer.
import { HELPFUL_ANSWERS, type HelpfulAnswer, type HelpfulDay } from '#lib/wiki/helpful.js';

export const isHelpfulAnswer = (a: unknown): a is HelpfulAnswer =>
	typeof a === 'string' && (HELPFUL_ANSWERS as readonly string[]).includes(a);

async function seenKey(day: string, pageId: string, ip: string): Promise<string> {
	const bytes = await crypto.subtle.digest(
		'SHA-256',
		new TextEncoder().encode(`helpful:${day}:${pageId}:${ip.trim().toLowerCase()}`)
	);
	return [...new Uint8Array(bytes).slice(0, 16)]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

export type HelpfulResult = 'counted' | 'repeat' | 'bad';

/**
 * What the guide page posts: `{ page, answer }`. Counts it unless this network already
 * answered for this guide today ('repeat'). Anything else, or a guide that is not live, is
 * 'bad' and stores nothing.
 */
export async function recordHelpful(
	db: D1Database,
	body: unknown,
	ip: string,
	day: string
): Promise<HelpfulResult> {
	const b = (body ?? {}) as { page?: unknown; answer?: unknown };
	const pageId = typeof b.page === 'string' ? b.page : '';
	if (!/^[A-Za-z0-9_-]{1,64}$/.test(pageId) || !isHelpfulAnswer(b.answer)) return 'bad';
	const live = await db
		.prepare(
			`SELECT 1 AS ok FROM wiki_pages WHERE id = ? AND archived_at IS NULL AND unpublished = 0`
		)
		.bind(pageId)
		.first<{ ok: number }>();
	if (!live) return 'bad';

	const key = await seenKey(day, pageId, ip || 'unknown');
	const [, seen] = await db.batch([
		db.prepare(`DELETE FROM wiki_helpful_seen WHERE day < ?`).bind(day),
		db.prepare(`INSERT OR IGNORE INTO wiki_helpful_seen (day, key) VALUES (?, ?)`).bind(day, key)
	]);
	if (!seen.meta.changes) return 'repeat';
	await db
		.prepare(
			`INSERT INTO wiki_helpful (day, page_id, answer, n) VALUES (?, ?, ?, 1)
			 ON CONFLICT (day, page_id, answer) DO UPDATE SET n = n + 1`
		)
		.bind(day, pageId, b.answer)
		.run();
	return 'counted';
}

/** Stored answers from `from` (inclusive), oldest first, one entry per guide and day. */
export async function listHelpful(db: D1Database, from: string): Promise<HelpfulDay[]> {
	const rows = await db
		.prepare(
			`SELECT day, page_id, answer, n FROM wiki_helpful WHERE day >= ? ORDER BY day, page_id`
		)
		.bind(from)
		.all<{ day: string; page_id: string; answer: string; n: number }>();
	const out = new Map<string, HelpfulDay>();
	for (const r of rows.results) {
		if (!isHelpfulAnswer(r.answer)) continue;
		const k = `${r.day}|${r.page_id}`;
		const d = out.get(k) ?? { day: r.day, pageId: r.page_id, yes: 0, no: 0 };
		d[r.answer] += r.n;
		out.set(k, d);
	}
	return [...out.values()];
}
