// "Did this help?" on the answer card, and questions it could not answer (table ask_feedback,
// migrations/0122), so coordinators see the guides that are missing or unclear ("Guide gaps"
// on /admin/search, docs/SEARCH.md "Learning from answers"). WORDS AND COUNTS ONLY, the same
// rules as search_misses: the asker is never stored, Roster names are dropped before saving,
// and "devices" counts people: the server's own check that this person has not reported these
// words today (report-limits.ts, a hashed key that lapses), never the browser's word.
import { addDays } from '#lib/search/dates.js';
import { normalise } from '#lib/search/text.js';
import { cleanMiss, rosterNameWords } from '../search-misses.js';
import { LOOP_DAYS, NEEDS_YOU } from './loop.js';
import { firstToday } from './report-limits.js';

export const ASK_VOTES = ['up', 'down', 'none', 'tell'] as const;
export type AskVote = (typeof ASK_VOTES)[number];

const COLUMN: Record<AskVote, string> = {
	up: 'helped',
	down: 'unhelpful',
	none: 'unanswered',
	tell: 'told'
};

/** The guide slug in a source link (`/wiki/<slug>` or `/wiki/<slug>#step`), else ''. */
export function guideSlugOf(href: unknown): string {
	if (typeof href !== 'string') return '';
	const m = /^\/wiki\/([a-z0-9][a-z0-9-/]*)(?:[#?].*)?$/.exec(href);
	return m ? m[1].replace(/\/+$/, '') : '';
}

/**
 * Count one vote for today. `person` (the asker's person key, never stored) counts once a day
 * per words in "devices"; a "yes" never counts one: only gaps ask for a coordinator. Any
 * `first` the browser sends is ignored. Returns false, storing nothing, for an unknown vote or
 * when no word is left once names are taken out.
 */
export async function recordAskFeedback(
	db: D1Database,
	input: { q?: unknown; vote?: unknown; first?: unknown; guide?: unknown },
	day: string,
	person: string | null = null
): Promise<boolean> {
	if (typeof input.q !== 'string' || !ASK_VOTES.includes(input.vote as AskVote)) return false;
	const vote = input.vote as AskVote;
	const words = cleanMiss(input.q, await rosterNameWords(db));
	if (!words) return false;
	let guide = guideSlugOf(input.guide);
	if (guide) {
		const known = await db
			.prepare(
				`SELECT 1 AS ok FROM wiki_pages WHERE slug = ?1 AND archived_at IS NULL AND unpublished = 0`
			)
			.bind(guide)
			.first<{ ok: number }>();
		if (!known) guide = '';
	}
	const device = vote !== 'up' && (await firstToday(db, 'feedback', person, words)) ? 1 : 0;
	const col = COLUMN[vote];
	await db
		.prepare(
			`INSERT INTO ask_feedback (day, words, ${col}, devices, guide) VALUES (?1, ?2, 1, ?3, ?4)
			 ON CONFLICT (day, words) DO UPDATE SET ${col} = ${col} + 1, devices = devices + ?3,
			 guide = CASE WHEN ?4 <> '' THEN ?4 ELSE guide END`
		)
		.bind(day, words, device, guide)
		.run();
	return true;
}

export interface GuideGap {
	/** The stemmed words, what "Done" is about (shared with the misses list). */
	norm: string;
	/** The most asked way of saying it. */
	words: string;
	unhelpful: number;
	unanswered: number;
	told: number;
	helped: number;
	devices: number;
	/** The guide the answer leaned on, to edit; null = start one. */
	guide: { id: string; slug: string; title: string } | null;
	last: string;
}

/** Questions the answer card did not help with in the last two weeks, most devices first. */
export async function guideGaps(db: D1Database, today: string, limit = 30): Promise<GuideGap[]> {
	const from = addDays(today, 1 - LOOP_DAYS);
	const [rows, done] = await Promise.all([
		db
			.prepare(
				`SELECT f.words, SUM(f.helped) AS helped, SUM(f.unhelpful) AS unhelpful,
				 SUM(f.unanswered) AS unanswered, SUM(f.told) AS told, SUM(f.devices) AS devices,
				 MAX(f.day) AS last, MAX(f.guide) AS guide
				 FROM ask_feedback f WHERE f.day >= ?1 GROUP BY f.words`
			)
			.bind(from)
			.all<Omit<GuideGap, 'norm' | 'guide'> & { guide: string }>(),
		db.prepare(`SELECT norm FROM search_miss_done`).all<{ norm: string }>()
	]);
	const handled = new Set(done.results.map((r) => r.norm));
	const groups = new Map<string, GuideGap & { slug: string; top: number }>();
	for (const r of rows.results) {
		const norm = normalise(r.words);
		if (!norm || handled.has(norm)) continue;
		const asked = r.unhelpful + r.unanswered + r.told + r.helped;
		let g = groups.get(norm);
		if (!g) {
			g = { ...r, norm, guide: null, slug: r.guide, top: asked };
			groups.set(norm, g);
			continue;
		}
		if (asked > g.top) {
			g.top = asked;
			g.words = r.words;
		}
		g.helped += r.helped;
		g.unhelpful += r.unhelpful;
		g.unanswered += r.unanswered;
		g.told += r.told;
		g.devices += r.devices;
		if (r.last > g.last) g.last = r.last;
		if (!g.slug && r.guide) g.slug = r.guide;
	}
	// A gap is something that did not help; a question everyone said yes to is not one.
	const gaps = [...groups.values()].filter((g) => g.unhelpful + g.unanswered + g.told > 0);
	const slugs = [...new Set(gaps.map((g) => g.slug).filter(Boolean))];
	const guides = slugs.length
		? (
				await db
					.prepare(
						`SELECT id, slug, title FROM wiki_pages
						 WHERE archived_at IS NULL AND unpublished = 0 AND slug IN (SELECT value FROM json_each(?1))`
					)
					.bind(JSON.stringify(slugs))
					.all<{ id: string; slug: string; title: string }>()
			).results
		: [];
	const bySlug = new Map(guides.map((g) => [g.slug, g]));
	return gaps
		.sort(
			(a, b) =>
				b.devices - a.devices ||
				b.told - a.told ||
				b.unhelpful + b.unanswered - (a.unhelpful + a.unanswered)
		)
		.slice(0, limit)
		.map(({ slug, top: _top, ...g }) => ({ ...g, guide: bySlug.get(slug) ?? null }));
}

/** Gaps that repeat enough for the coordinators' "Needs you" list (three devices, like misses). */
export async function repeatedGaps(db: D1Database, today: string): Promise<GuideGap[]> {
	return (await guideGaps(db, today)).filter((g) => g.devices >= NEEDS_YOU);
}
