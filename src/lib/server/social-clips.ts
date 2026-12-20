// The sermon clip picker in D1 (social_sermons and social_clips, migration 0114; docs/REFERENCE.md
// "Social desk"). App-owned: nothing goes to the Sheet, nobody is emailed or pushed, nothing is
// deleted (archive sets archived_at). The person on every write is the caller's rota name
// (`locals.rota`), never a form field. Every write is audited. The preacher's OK
// (`giveOk`, `takeBackOk`) is for people with `clips.approve`, checked by the route; the
// guard that keeps an unapproved clip's post from Ready lives in `movePost` (server/social.ts).
import { audit } from './db.js';
import {
	cleanClip,
	cleanSermon,
	titleFromHook,
	type ClipProblem,
	type SermonProblem
} from '#lib/social-clips.js';
import type { PostState } from '#lib/social.js';

export interface Sermon {
	week: string;
	link: string;
	title: string;
	setBy: string;
	setAt: string;
}

export interface Clip {
	id: string;
	week: string;
	start: number;
	end: number;
	hook: string;
	note: string;
	createdBy: string;
	createdAt: string;
	okBy: string | null;
	okAt: string | null;
	/** The live post card made from this mark, or null. */
	post: { id: string; state: PostState; title: string } | null;
}

interface ClipRow {
	id: string;
	week: string;
	start_s: number;
	end_s: number;
	hook: string;
	note: string;
	created_by: string;
	created_at: string;
	ok_by: string | null;
	ok_at: string | null;
	post_id: string | null;
	post_state: string | null;
	post_title: string | null;
}

const toClip = (r: ClipRow): Clip => ({
	id: r.id,
	week: r.week,
	start: r.start_s,
	end: r.end_s,
	hook: r.hook,
	note: r.note,
	createdBy: r.created_by,
	createdAt: r.created_at,
	okBy: r.ok_by,
	okAt: r.ok_at,
	post:
		r.post_id && r.post_state
			? { id: r.post_id, state: r.post_state as PostState, title: r.post_title ?? '' }
			: null
});

const CLIP_SELECT = `SELECT c.*, p.state AS post_state, p.title AS post_title
	FROM social_clips c
	LEFT JOIN social_posts p ON p.id = c.post_id AND p.archived_at IS NULL`;

// ---------- the week's sermon ----------

/** The sermon link and title for a week's board, or null. */
export async function getSermon(db: D1Database, week: string): Promise<Sermon | null> {
	const r = await db
		.prepare(`SELECT week, link, title, set_by, set_at FROM social_sermons WHERE week = ?`)
		.bind(week)
		.first<{ week: string; link: string; title: string; set_by: string; set_at: string }>();
	return r
		? { week: r.week, link: r.link, title: r.title, setBy: r.set_by, setAt: r.set_at }
		: null;
}

export type SermonWrite = { ok: true; sermon: Sermon } | { ok: false; problem: SermonProblem };

/** Set or change the week's sermon (social.read). One row per week: the link replaces the last. */
export async function setSermon(
	db: D1Database,
	week: string,
	raw: Record<string, unknown>,
	by: string,
	now = new Date()
): Promise<SermonWrite> {
	const c = cleanSermon(raw);
	if (!c.ok) return c;
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO social_sermons (week, link, title, set_by, set_at) VALUES (?, ?, ?, ?, ?)
			 ON CONFLICT (week) DO UPDATE SET link = excluded.link, title = excluded.title,
			 set_by = excluded.set_by, set_at = excluded.set_at`
		)
		.bind(week, c.value.link, c.value.title, by, at)
		.run();
	await audit(db, by, 'social.sermon', { week });
	return {
		ok: true,
		sermon: { week, link: c.value.link, title: c.value.title, setBy: by, setAt: at }
	};
}

// ---------- clip marks ----------

/** The live marks on a week's sermon, in the order they were added, with their post's state. */
export async function listClips(db: D1Database, week: string): Promise<Clip[]> {
	const { results } = await db
		.prepare(
			`${CLIP_SELECT} WHERE c.week = ? AND c.archived_at IS NULL ORDER BY c.start_s, c.created_at, c.id`
		)
		.bind(week)
		.all<ClipRow>();
	return results.map(toClip);
}

/** One live mark, or null. `withArchived` also finds one taken off the week (a post card's own). */
export async function getClip(
	db: D1Database,
	id: string,
	withArchived = false
): Promise<Clip | null> {
	if (!/^[a-z0-9-]{1,64}$/.test(id)) return null;
	const r = await db
		.prepare(`${CLIP_SELECT} WHERE c.id = ?${withArchived ? '' : ' AND c.archived_at IS NULL'}`)
		.bind(id)
		.first<ClipRow>();
	return r ? toClip(r) : null;
}

/** Which of these marks have the preacher's OK (a mark that is gone has nothing to wait for). */
export async function okByClip(
	db: D1Database,
	ids: readonly string[]
): Promise<Map<string, boolean>> {
	const out = new Map<string, boolean>();
	if (!ids.length) return out;
	const { results } = await db
		.prepare(`SELECT id, ok_at FROM social_clips WHERE id IN (${ids.map(() => '?').join(',')})`)
		.bind(...ids)
		.all<{ id: string; ok_at: string | null }>();
	for (const r of results) out.set(r.id, r.ok_at !== null);
	return out;
}

export type ClipWrite = { ok: true; clip: Clip } | { ok: false; problem: ClipProblem };

/** "Mark a clip": anyone with social.read. It starts without the preacher's OK. */
export async function addClip(
	db: D1Database,
	week: string,
	raw: Record<string, unknown>,
	by: string,
	now = new Date()
): Promise<ClipWrite> {
	const c = cleanClip(raw);
	if (!c.ok) return c;
	const id = `clip-${crypto.randomUUID().slice(0, 12)}`;
	await db
		.prepare(
			`INSERT INTO social_clips (id, week, start_s, end_s, hook, note, created_by, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, week, c.value.start, c.value.end, c.value.hook, c.value.note, by, now.toISOString())
		.run();
	await audit(db, by, 'social.clip', { id, week });
	return { ok: true, clip: (await getClip(db, id))! };
}

/**
 * Take a mark off the week (the row stays). Your own mark, or anyone's when the route passes
 * `manage` (social.manage). A post already made from it stays on the board.
 */
export async function archiveClip(
	db: D1Database,
	id: string,
	by: string,
	manage: boolean,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE social_clips SET archived_at = ?, archived_by = ?
			 WHERE id = ? AND archived_at IS NULL AND (? = 1 OR created_by = ?)`
		)
		.bind(now.toISOString(), by, id, manage ? 1 : 0, by)
		.run();
	const ok = (r.meta?.changes ?? 0) > 0;
	if (ok) await audit(db, by, 'social.clip-archive', { id });
	return ok;
}

// ---------- the preacher's OK ----------

/** Give the preacher's OK (the route needs clips.approve). Already given reads as not done. */
export async function giveOk(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE social_clips SET ok_by = ?, ok_at = ?
			 WHERE id = ? AND ok_at IS NULL AND archived_at IS NULL`
		)
		.bind(by, now.toISOString(), id)
		.run();
	const ok = (r.meta?.changes ?? 0) > 0;
	if (ok) await audit(db, by, 'social.clip-ok', { id });
	return ok;
}

/**
 * Take the OK back (the route needs clips.approve). A post made from the mark that is Ready to
 * post drops back to Being made; a Posted card is never touched (it is already out).
 */
export async function takeBackOk(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE social_clips SET ok_by = NULL, ok_at = NULL
			 WHERE id = ? AND ok_at IS NOT NULL AND archived_at IS NULL`
		)
		.bind(id)
		.run();
	if ((r.meta?.changes ?? 0) === 0) return false;
	await db
		.prepare(
			`UPDATE social_posts SET state = 'making', updated_by = ?, updated_at = ?
			 WHERE clip_id = ? AND state = 'ready' AND archived_at IS NULL`
		)
		.bind(by, now.toISOString(), id)
		.run();
	await audit(db, by, 'social.clip-ok-back', { id });
	return true;
}

// ---------- a mark becomes a post ----------

export type ClipPostOutcome =
	{ ok: true; postId: string } | { ok: false; problem: 'missing' | 'already' };

/**
 * "Make a post": one guarded UPDATE claims the mark (post_id is still empty), so a mark makes at
 * most one post however many people press it. The post is a Vertical clip Idea on the mark's
 * week with the hook as its title and its first caption, linked by clip_id.
 */
export async function clipToPost(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<ClipPostOutcome> {
	const clip = await getClip(db, id);
	if (!clip) return { ok: false, problem: 'missing' };
	const postId = `post-${crypto.randomUUID().slice(0, 12)}`;
	const at = now.toISOString();
	const claim = await db
		.prepare(
			`UPDATE social_clips SET post_id = ?
			 WHERE id = ? AND post_id IS NULL AND archived_at IS NULL`
		)
		.bind(postId, id)
		.run();
	if ((claim.meta?.changes ?? 0) === 0) return { ok: false, problem: 'already' };
	try {
		await db
			.prepare(
				`INSERT INTO social_posts (id, week, day, format, platform, title, caption, clip_id, created_by, created_at, updated_by, updated_at)
				 VALUES (?, ?, NULL, 'clip', 'both', ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(postId, clip.week, titleFromHook(clip.hook), clip.hook, id, by, at, by, at)
			.run();
	} catch (e) {
		// Never leave a mark pointing at a post that does not exist.
		await db.prepare(`UPDATE social_clips SET post_id = NULL WHERE id = ?`).bind(id).run();
		throw e;
	}
	await audit(db, by, 'social.clip-post', { id, post: postId });
	return { ok: true, postId };
}

// ---------- waiting for the OK ----------

export interface ClipWaiting {
	id: string;
	week: string;
	start: number;
	end: number;
	hook: string;
	note: string;
	/** The week's sermon link and title, or null when none was set. */
	link: string | null;
	sermonTitle: string;
	createdBy: string;
	/** Who gave the OK, for a mark that has it. */
	okBy: string | null;
}

interface WaitingRow {
	id: string;
	week: string;
	start_s: number;
	end_s: number;
	hook: string;
	note: string;
	created_by: string;
	ok_by: string | null;
	link: string | null;
	sermon_title: string | null;
}

const toWaiting = (r: WaitingRow): ClipWaiting => ({
	id: r.id,
	week: r.week,
	start: r.start_s,
	end: r.end_s,
	hook: r.hook,
	note: r.note,
	link: r.link,
	sermonTitle: r.sermon_title ?? '',
	createdBy: r.created_by,
	okBy: r.ok_by
});

const WAITING_SELECT = `SELECT c.id, c.week, c.start_s, c.end_s, c.hook, c.note, c.created_by, c.ok_by,
	        s.link AS link, s.title AS sermon_title
	 FROM social_clips c LEFT JOIN social_sermons s ON s.week = c.week`;

/** Marks still waiting for the preacher's OK, newest week first (the approve screen). */
export async function listClipsWaiting(db: D1Database, limit = 50): Promise<ClipWaiting[]> {
	const { results } = await db
		.prepare(
			`${WAITING_SELECT} WHERE c.ok_at IS NULL AND c.archived_at IS NULL
			 ORDER BY c.week DESC, c.start_s, c.id LIMIT ?`
		)
		.bind(limit)
		.all<WaitingRow>();
	return results.map(toWaiting);
}

/** Marks that have the OK, most recently given first, so one can still be taken back. */
export async function listClipsOkd(db: D1Database, limit = 20): Promise<ClipWaiting[]> {
	const { results } = await db
		.prepare(
			`${WAITING_SELECT} WHERE c.ok_at IS NOT NULL AND c.archived_at IS NULL
			 ORDER BY c.ok_at DESC, c.id LIMIT ?`
		)
		.bind(limit)
		.all<WaitingRow>();
	return results.map(toWaiting);
}

/** The oldest week with a mark still waiting, for a leader whose only list is the Social desk's week. */
export async function oldestClipWeek(db: D1Database): Promise<string | null> {
	const r = await db
		.prepare(
			`SELECT MIN(week) AS week FROM social_clips WHERE ok_at IS NULL AND archived_at IS NULL`
		)
		.first<{ week: string | null }>();
	return r?.week ?? null;
}

/** How many marks wait for the OK (the "Needs you" row). */
export async function countClipsWaiting(db: D1Database): Promise<number> {
	const r = await db
		.prepare(`SELECT COUNT(*) AS n FROM social_clips WHERE ok_at IS NULL AND archived_at IS NULL`)
		.first<{ n: number }>();
	return r?.n ?? 0;
}
