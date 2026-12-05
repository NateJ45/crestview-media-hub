// The social desk's month look-back in D1 (social_months, social_highlights; migration 0115;
// docs/REFERENCE.md "Social desk"). App-owned: nothing goes to the Sheet, nobody is emailed, the hub never
// calls Meta. The poster types the numbers by hand. Nothing is deleted (archive sets
// archived_at). The person on every write is the caller's rota name, never a form field, and
// every write is audited (the audit detail holds ids and the month, never the numbers).
//
// These helpers do not check who is asking: every route load and action calls
// requireCan(locals, 'social.manage'). The ONE thing safe for `social.read` is `repostIdeas`,
// which returns titles only, never a number.
import { audit } from './db.js';
import {
	cleanHighlight,
	cleanMonthInput,
	isMonth,
	type LookbackProblem,
	type MonthViews
} from '#lib/social-lookback.js';
import type { Platform } from '#lib/social.js';

export interface Highlight {
	id: string;
	month: string;
	title: string;
	platform: Platform;
	postedOn: string | null;
	views: number;
	note: string;
	repost: boolean;
	postId: string | null;
	createdBy: string;
	createdAt: string;
}

interface HRow {
	id: string;
	month: string;
	title: string;
	platform: string;
	posted_on: string | null;
	views: number;
	note: string;
	repost: number;
	post_id: string | null;
	created_by: string;
	created_at: string;
}

const toHighlight = (r: HRow): Highlight => ({
	id: r.id,
	month: r.month,
	title: r.title,
	platform: r.platform as Platform,
	postedOn: r.posted_on,
	views: r.views,
	note: r.note,
	repost: r.repost === 1,
	postId: r.post_id,
	createdBy: r.created_by,
	createdAt: r.created_at
});

export interface MonthRow {
	month: string;
	viewsPerDay: number | null;
	note: string;
	setBy: string | null;
	setAt: string | null;
}

/** One month's numbers (empty when nothing is typed yet). */
export async function getMonth(db: D1Database, month: string): Promise<MonthRow> {
	const r = await db
		.prepare(`SELECT views_per_day, note, set_by, set_at FROM social_months WHERE month = ?`)
		.bind(month)
		.first<{ views_per_day: number | null; note: string; set_by: string; set_at: string }>();
	return {
		month,
		viewsPerDay: r?.views_per_day ?? null,
		note: r?.note ?? '',
		setBy: r?.set_by ?? null,
		setAt: r?.set_at ?? null
	};
}

/** Views per day for each of the given months, in the order given (null = none typed). */
export async function monthsViews(
	db: D1Database,
	months: readonly string[]
): Promise<MonthViews[]> {
	if (!months.length) return [];
	const marks = months.map(() => '?').join(',');
	const { results } = await db
		.prepare(`SELECT month, views_per_day FROM social_months WHERE month IN (${marks})`)
		.bind(...months)
		.all<{ month: string; views_per_day: number | null }>();
	const by = new Map(results.map((r) => [r.month, r.views_per_day]));
	return months.map((month) => ({ month, viewsPerDay: by.get(month) ?? null }));
}

export type LookbackWrite = { ok: true } | { ok: false; problem: LookbackProblem | 'missing' };

/** Saves the month's views per day and note (creates the row the first time). */
export async function setMonth(
	db: D1Database,
	month: string,
	raw: Record<string, unknown>,
	by: string,
	now = new Date()
): Promise<LookbackWrite> {
	if (!isMonth(month)) return { ok: false, problem: 'month' };
	const c = cleanMonthInput(raw);
	if (!c.ok) return c;
	await db
		.prepare(
			`INSERT INTO social_months (month, views_per_day, note, set_by, set_at) VALUES (?, ?, ?, ?, ?)
			 ON CONFLICT (month) DO UPDATE SET views_per_day = excluded.views_per_day,
			   note = excluded.note, set_by = excluded.set_by, set_at = excluded.set_at`
		)
		.bind(month, c.value.viewsPerDay, c.value.note, by, now.toISOString())
		.run();
	await audit(db, by, 'social.lookback.month', { month });
	return { ok: true };
}

/** The month's best posts that are not archived, most views first. */
export async function listHighlights(db: D1Database, month: string): Promise<Highlight[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM social_highlights WHERE month = ? AND archived_at IS NULL
			 ORDER BY views DESC, created_at, id`
		)
		.bind(month)
		.all<HRow>();
	return results.map(toHighlight);
}

export async function addHighlight(
	db: D1Database,
	month: string,
	raw: Record<string, unknown>,
	by: string,
	now = new Date()
): Promise<LookbackWrite & { id?: string }> {
	if (!isMonth(month)) return { ok: false, problem: 'month' };
	const c = cleanHighlight(raw);
	if (!c.ok) return c;
	const v = c.value;
	const id = `hl-${crypto.randomUUID().slice(0, 12)}`;
	await db
		.prepare(
			`INSERT INTO social_highlights (id, month, title, platform, posted_on, views, note, repost, created_by, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			month,
			v.title,
			v.platform,
			v.postedOn,
			v.views,
			v.note,
			v.repost ? 1 : 0,
			by,
			now.toISOString()
		)
		.run();
	await audit(db, by, 'social.lookback.add', { id, month });
	return { ok: true, id };
}

/** Edits a best post that is still on the list. */
export async function saveHighlight(
	db: D1Database,
	id: string,
	raw: Record<string, unknown>,
	by: string
): Promise<LookbackWrite> {
	const c = cleanHighlight(raw);
	if (!c.ok) return c;
	const v = c.value;
	const r = await db
		.prepare(
			`UPDATE social_highlights SET title = ?, platform = ?, posted_on = ?, views = ?, note = ?, repost = ?
			 WHERE id = ? AND archived_at IS NULL`
		)
		.bind(v.title, v.platform, v.postedOn, v.views, v.note, v.repost ? 1 : 0, id)
		.run();
	if ((r.meta?.changes ?? 0) === 0) return { ok: false, problem: 'missing' };
	await audit(db, by, 'social.lookback.save', { id });
	return { ok: true };
}

/** The "Worth reposting" toggle on its own. */
export async function setRepost(
	db: D1Database,
	id: string,
	repost: boolean,
	by: string
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE social_highlights SET repost = ? WHERE id = ? AND archived_at IS NULL`)
		.bind(repost ? 1 : 0, id)
		.run();
	const ok = (r.meta?.changes ?? 0) > 0;
	if (ok) await audit(db, by, 'social.lookback.repost', { id, repost });
	return ok;
}

/** Takes a best post off the list. The row stays. */
export async function archiveHighlight(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE social_highlights SET archived_at = ?, archived_by = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), by, id)
		.run();
	const ok = (r.meta?.changes ?? 0) > 0;
	if (ok) await audit(db, by, 'social.lookback.archive', { id });
	return ok;
}

// ---------- worth reposting: the only part social.read may see ----------

export interface RepostIdea {
	id: string;
	title: string;
}

/**
 * Titles of the posts marked "Worth reposting", newest first. Selects only the id and the title:
 * the numbers, the notes and the people never leave the database here.
 */
export async function repostIdeas(db: D1Database, limit = 12): Promise<RepostIdea[]> {
	const { results } = await db
		.prepare(
			`SELECT id, title FROM social_highlights WHERE repost = 1 AND archived_at IS NULL
			 ORDER BY month DESC, created_at DESC, id LIMIT ?`
		)
		.bind(limit)
		.all<RepostIdea>();
	return results.map((r) => ({ id: r.id, title: r.title }));
}

/** The title of one reposting idea, or null when it is not on the list. */
export async function repostTitle(db: D1Database, id: string): Promise<string | null> {
	if (!/^[a-z0-9-]{1,64}$/.test(id)) return null;
	const r = await db
		.prepare(
			`SELECT title FROM social_highlights WHERE id = ? AND repost = 1 AND archived_at IS NULL`
		)
		.bind(id)
		.first<{ title: string }>();
	return r?.title ?? null;
}
