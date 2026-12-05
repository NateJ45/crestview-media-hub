// The social desk's week planner in D1 (social_posts, migration 0112; docs/REFERENCE.md "Social desk").
// App-owned: nothing goes to the Sheet, nobody is emailed or pushed, nothing is deleted
// (archive sets archived_at). The person on every write is the caller's rota name
// (`locals.rota`), never a form field. Every write is audited.
//
// Safe to post: a card cannot reach Ready to post (or Posted) while any media item on it
// fails `isPublicReady`, with the under-18 hold read for BOTH the website and the social
// consent. The check runs on the server at the move, whatever the page showed.
import { audit } from './db.js';
import { socialLine } from './chat-lines.js';
import {
	getMedia,
	isPublicReady,
	isVideo,
	listMedia,
	mediaImage,
	posterUrl,
	OWN_POSTER
} from './media.js';
import type { Media } from './media.js';
import { mediaHolds } from './minors.js';
import { createShoot, setShootStatus } from './shoots.js';
import type { Shoot, ShootProblem } from '#lib/shoots.js';
import {
	carried,
	canCarry,
	cleanNewPost,
	cleanPostEdit,
	moveCheck,
	safeReason,
	SAFE_WORDS,
	isState,
	type Account,
	type MoveProblem,
	type PostProblem,
	type PostState,
	type SafeProblem,
	type SocialPost
} from '#lib/social.js';

interface Row {
	id: string;
	week: string;
	day: string | null;
	format: string;
	platform: string;
	title: string;
	state: string;
	maker: string | null;
	caption: string;
	next_step: string;
	media: string;
	ticks: string;
	clip_id: string | null;
	format_key: string | null;
	carried_from: string | null;
	shoot_id: string | null;
	posted_at: string | null;
	posted_by: string | null;
	created_by: string;
	created_at: string;
	updated_by: string;
	updated_at: string;
	archived_at: string | null;
	account: string;
	check_asked_at: string | null;
	check_asked_by: string | null;
	people_checked_at: string | null;
	people_checked_by: string | null;
	approved_at: string | null;
	approved_by: string | null;
	change_note: string;
	taken_down_at: string | null;
	taken_down_by: string | null;
	taken_down_reason: string | null;
}

function list(json: string): string[] {
	try {
		const v = JSON.parse(json);
		return Array.isArray(v) ? v.map(String) : [];
	} catch {
		return [];
	}
}

const toPost = (r: Row): SocialPost => ({
	id: r.id,
	week: r.week,
	day: r.day,
	format: r.format as SocialPost['format'],
	platform: r.platform as SocialPost['platform'],
	title: r.title,
	state: r.state as PostState,
	maker: r.maker,
	caption: r.caption,
	nextStep: r.next_step,
	media: list(r.media),
	ticks: list(r.ticks),
	clipId: r.clip_id,
	formatKey: r.format_key,
	carriedFrom: r.carried_from,
	shootId: r.shoot_id,
	account: r.account === 'youth' ? 'youth' : 'main',
	checkAskedAt: r.check_asked_at,
	checkAskedBy: r.check_asked_by,
	peopleCheckedAt: r.people_checked_at,
	peopleCheckedBy: r.people_checked_by,
	approvedAt: r.approved_at,
	approvedBy: r.approved_by,
	changeNote: r.change_note ?? '',
	takenDownAt: r.taken_down_at,
	takenDownBy: r.taken_down_by,
	takenDownReason: r.taken_down_reason,
	postedAt: r.posted_at,
	postedBy: r.posted_by,
	createdBy: r.created_by,
	createdAt: r.created_at,
	updatedBy: r.updated_by,
	updatedAt: r.updated_at
});

/**
 * The cards on one week's board for one account (not archived), by day (any day last), then
 * when added. Main is the default, so every Main caller reads exactly what it did.
 */
export async function listWeek(
	db: D1Database,
	week: string,
	account: Account = 'main'
): Promise<SocialPost[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM social_posts WHERE week = ? AND account = ? AND archived_at IS NULL
			 ORDER BY (day IS NULL), day, created_at, id`
		)
		.bind(week, account)
		.all<Row>();
	return results.map(toPost);
}

/** One live card, or null (archived cards are gone from the board). */
export async function getPost(db: D1Database, id: string): Promise<SocialPost | null> {
	if (!/^[a-z0-9-]{1,64}$/.test(id)) return null;
	const r = await db
		.prepare(`SELECT * FROM social_posts WHERE id = ? AND archived_at IS NULL`)
		.bind(id)
		.first<Row>();
	return r ? toPost(r) : null;
}

export type PostWrite =
	{ ok: true; post: SocialPost } | { ok: false; problem: PostProblem | 'missing' | 'stale' };

/**
 * "Add an idea": anyone with social.read (Main) or social.youth.make (Youth, the board's tab,
 * re-checked by the route). It starts as an Idea with no maker. The account is fixed here.
 */
export async function addPost(
	db: D1Database,
	week: string,
	raw: Record<string, unknown>,
	by: string,
	now = new Date(),
	account: Account = 'main'
): Promise<PostWrite> {
	const c = cleanNewPost(raw, week, account);
	if (!c.ok) return c;
	const at = now.toISOString();
	const id = `post-${crypto.randomUUID().slice(0, 12)}`;
	const r = await db
		.prepare(
			`INSERT INTO social_posts (id, week, day, format, platform, title, created_by, created_at, updated_by, updated_at, account)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
		)
		.bind(
			id,
			week,
			c.value.day,
			c.value.format,
			c.value.platform,
			c.value.title,
			by,
			at,
			by,
			at,
			account
		)
		.first<Row>();
	await audit(db, by, 'social.add', { id, week, format: c.value.format, account });
	return { ok: true, post: toPost(r!) };
}

/**
 * Save the post card: name, format, where, day, caption, next step and media. Guarded by
 * `expectedUpdatedAt` so two people editing at once do not overwrite each other. A card that
 * gains an item that is not cleared drops back from Ready to Being made (never from Posted).
 */
export async function savePost(
	db: D1Database,
	id: string,
	raw: Record<string, unknown>,
	by: string,
	expectedUpdatedAt: string,
	now = new Date()
): Promise<PostWrite> {
	const p = await getPost(db, id);
	if (!p) return { ok: false, problem: 'missing' };
	const c = cleanPostEdit(raw, p.week, p.account);
	if (!c.ok) return c;
	let state = p.state;
	// A Posted card cannot drop back, so a picture added to it must pass the same check first.
	if (state === 'posted') {
		const added = c.value.media.filter((m) => !p.media.includes(m));
		if ((await safetyOf(db, added)).length) return { ok: false, problem: 'posted-media' };
	}
	if (state === 'ready' && (await safetyOf(db, c.value.media)).length) state = 'making';
	// Youth: a changed picture list needs the people checked again, and drops Ready to Being made
	// (never from Posted). Main cards are untouched by this.
	const youthMediaChanged =
		p.account === 'youth' &&
		p.state !== 'posted' &&
		JSON.stringify(c.value.media) !== JSON.stringify(p.media);
	if (youthMediaChanged && state === 'ready') state = 'making';
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE social_posts SET title = ?, format = ?, platform = ?, day = ?, caption = ?, next_step = ?,
			 media = ?, state = ?, updated_by = ?, updated_at = ?,
			 people_checked_at = CASE WHEN ? = 1 THEN NULL ELSE people_checked_at END,
			 people_checked_by = CASE WHEN ? = 1 THEN NULL ELSE people_checked_by END,
			 approved_at = CASE WHEN ? = 'making' AND ? = 'ready' THEN NULL ELSE approved_at END,
			 approved_by = CASE WHEN ? = 'making' AND ? = 'ready' THEN NULL ELSE approved_by END
			 WHERE id = ? AND updated_at = ? AND archived_at IS NULL RETURNING *`
		)
		.bind(
			c.value.title,
			c.value.format,
			c.value.platform,
			c.value.day,
			c.value.caption,
			c.value.nextStep,
			JSON.stringify(c.value.media),
			state,
			by,
			at,
			youthMediaChanged ? 1 : 0,
			youthMediaChanged ? 1 : 0,
			state,
			p.state,
			state,
			p.state,
			id,
			expectedUpdatedAt
		)
		.first<Row>();
	if (!r) return { ok: false, problem: 'stale' };
	await audit(db, by, 'social.save', { id });
	return { ok: true, post: toPost(r) };
}

/** "I'll make it" (maker = me) or "Let it go" (only my own). */
export async function setMaker(
	db: D1Database,
	id: string,
	me: string,
	take: boolean,
	now = new Date()
): Promise<boolean> {
	const at = now.toISOString();
	const r = take
		? await db
				.prepare(
					`UPDATE social_posts SET maker = ?, state = CASE WHEN state = 'idea' THEN 'making' ELSE state END,
					 updated_by = ?, updated_at = ? WHERE id = ? AND archived_at IS NULL AND maker IS NULL`
				)
				.bind(me, me, at, id)
				.run()
		: await db
				.prepare(
					`UPDATE social_posts SET maker = NULL, updated_by = ?, updated_at = ?
					 WHERE id = ? AND archived_at IS NULL AND maker = ?`
				)
				.bind(me, at, id, me)
				.run();
	const ok = (r.meta?.changes ?? 0) > 0;
	if (ok) await audit(db, me, take ? 'social.take' : 'social.letgo', { id });
	return ok;
}

/** Tick or untick one checklist step on a card. Untick keeps nothing else changed. */
export async function tickStep(
	db: D1Database,
	id: string,
	step: string,
	on: boolean,
	by: string,
	now = new Date()
): Promise<boolean> {
	if (!/^[A-Za-z0-9_-]{1,64}$/.test(step)) return false;
	const p = await getPost(db, id);
	if (!p) return false;
	const ticks = on ? [...new Set([...p.ticks, step])] : p.ticks.filter((t) => t !== step);
	const r = await db
		.prepare(
			`UPDATE social_posts SET ticks = ?, updated_by = ?, updated_at = ?
			 WHERE id = ? AND archived_at IS NULL`
		)
		.bind(JSON.stringify(ticks), by, now.toISOString(), id)
		.run();
	return (r.meta?.changes ?? 0) > 0;
}

export type MoveOutcome =
	{ ok: true; post: SocialPost } | { ok: false; problem: MoveProblem; safety?: SafeProblem[] };

/** Move a card one step. `manage` = the caller can `social.manage` (asked by the route). */
export async function movePost(
	db: D1Database,
	id: string,
	to: unknown,
	by: string,
	manage: boolean,
	now = new Date()
): Promise<MoveOutcome> {
	const p = await getPost(db, id);
	if (!p) return { ok: false, problem: 'missing' };
	if (!isState(to)) return { ok: false, problem: 'not-allowed' };
	const forward = to === 'ready' || to === 'posted';
	const safety = forward ? await safetyOf(db, p.media) : [];
	// A card made from a sermon clip also needs the preacher's OK (social-clips.ts).
	const clipOk = forward && p.clipId ? await clipHasOk(db, p.clipId) : true;
	const problem = moveCheck(p.state, to, { manage, safe: safety.length === 0, clipOk });
	if (problem) return { ok: false, problem, ...(problem === 'not-safe' ? { safety } : {}) };
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE social_posts SET state = ?,
			 posted_at = CASE WHEN ? = 'posted' THEN ? ELSE NULL END,
			 posted_by = CASE WHEN ? = 'posted' THEN ? ELSE NULL END,
			 updated_by = ?, updated_at = ?
			 WHERE id = ? AND state = ? AND archived_at IS NULL RETURNING *`
		)
		.bind(to, to, at, to, by, by, at, id, p.state)
		.first<Row>();
	if (!r) return { ok: false, problem: 'missing' };
	await audit(db, by, 'social.move', { id, from: p.state, to });
	await socialLine(db, { id, state: to, account: r.account }, now);
	return { ok: true, post: toPost(r) };
}

/** Has this sermon clip mark the preacher's OK? Rows are never deleted, so a missing mark reads as no OK (strict). */
export async function clipHasOk(db: D1Database, clipId: string): Promise<boolean> {
	const r = await db
		.prepare(`SELECT ok_at FROM social_clips WHERE id = ?`)
		.bind(clipId)
		.first<{ ok_at: string | null }>();
	return r ? r.ok_at !== null : false;
}

/** Move an unposted card to next week (`social.manage`). It keeps everything else. */
export async function carryPost(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<PostWrite> {
	const p = await getPost(db, id);
	if (!p) return { ok: false, problem: 'missing' };
	if (!canCarry(p)) return { ok: false, problem: 'stale' };
	const to = carried(p);
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE social_posts SET week = ?, day = ?, carried_from = ?, updated_by = ?, updated_at = ?
			 WHERE id = ? AND state <> 'posted' AND archived_at IS NULL RETURNING *`
		)
		.bind(to.week, to.day, to.carriedFrom, by, at, id)
		.first<Row>();
	if (!r) return { ok: false, problem: 'stale' };
	await audit(db, by, 'social.carry', { id, to: to.week });
	return { ok: true, post: toPost(r) };
}

/** Take a card off the board (`social.manage`). The row stays. */
export async function archivePost(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE social_posts SET archived_at = ?, archived_by = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), by, id)
		.run();
	const ok = (r.meta?.changes ?? 0) > 0;
	if (ok) {
		// A clip mark whose post left the board can make a new post.
		await db.prepare(`UPDATE social_clips SET post_id = NULL WHERE post_id = ?`).bind(id).run();
		await audit(db, by, 'social.archive', { id });
	}
	return ok;
}

// ---------- safe to post ----------

/** Media held for social: an under-18 linked to it without social consent, or named in it. */
async function socialHeld(db: D1Database, media: readonly Media[]): Promise<Set<string>> {
	const holds = await mediaHolds(db, media, 'social');
	return new Set(holds.keys());
}

/**
 * What stops these media items going out, in card order. Empty = safe. Uses `isPublicReady`
 * with the hold for BOTH consents (the website one comes from getMedia, the social one here),
 * so the social desk never posts anything a public page could not show.
 */
export async function safetyOf(db: D1Database, ids: readonly string[]): Promise<SafeProblem[]> {
	if (!ids.length) return [];
	const found = await Promise.all(ids.map((id) => getMedia(db, id)));
	const media = found.filter((m): m is Media => !!m);
	const social = await socialHeld(db, media);
	const out: SafeProblem[] = [];
	ids.forEach((id, i) => {
		const m = found[i];
		const held = !!m && (m.held || social.has(m.id));
		if (m && isPublicReady({ ...m, held })) return;
		const reason = safeReason(m ? { ...m, held } : null) ?? 'hold';
		out.push({ id, reason, words: SAFE_WORDS[reason] });
	});
	return out;
}

export interface MediaChoice {
	id: string;
	video: boolean;
	/** Cleared for public use (and for social). */
	ready: boolean;
	/** A small picture to show, only for cleared items (others are not served to the team). */
	thumb: string | null;
	/** The description for cleared items; the file's id for the rest (its words may name someone). */
	label: string;
}

/** The newest library items for the post card's picker, each marked cleared or not. */
export async function mediaChoices(db: D1Database, limit = 120): Promise<MediaChoice[]> {
	const all = (await listMedia(db, { filter: 'all' })).slice(0, limit);
	const social = await socialHeld(db, all);
	return all.map((m) => {
		const ready = isPublicReady({ ...m, held: m.held || social.has(m.id) });
		const thumb = !ready
			? null
			: isVideo(m)
				? m.poster === OWN_POSTER
					? posterUrl(m.id)
					: null
				: mediaImage(m).src;
		return { id: m.id, video: isVideo(m), ready, thumb, label: ready ? m.alt : m.id };
	});
}

// ---------- shoot drafts ----------

export type ShootDraft =
	{ ok: true; shoot: Shoot } | { ok: false; problem: ShootProblem | 'missing' | 'already' };

/**
 * "Ask for a shoot": draft a shoot on the shoot board from a post card (the route needs
 * `social.manage`; the card links the shoot once).
 * The form goes through the shoot board's own rules (`createShoot`), the shoot is made by the
 * caller, and the card links to it once: a guarded UPDATE where no shoot is linked yet. A second
 * draft on the same card is refused, and a draft that loses a race is archived, not left behind.
 */
export async function draftShoot(
	db: D1Database,
	postId: string,
	raw: Record<string, unknown>,
	by: string,
	now = new Date()
): Promise<ShootDraft> {
	const p = await getPost(db, postId);
	if (!p) return { ok: false, problem: 'missing' };
	if (p.shootId) return { ok: false, problem: 'already' };
	const made = await createShoot(db, raw, by, now);
	if (!made.ok) return made;
	const r = await db
		.prepare(
			`UPDATE social_posts SET shoot_id = ?, updated_by = ?, updated_at = ?
			 WHERE id = ? AND shoot_id IS NULL AND archived_at IS NULL`
		)
		.bind(made.shoot.id, by, now.toISOString(), postId)
		.run();
	if ((r.meta?.changes ?? 0) === 0) {
		await setShootStatus(db, made.shoot.id, 'archived', by, now);
		return { ok: false, problem: 'already' };
	}
	await audit(db, by, 'social.shoot', { id: postId, shoot: made.shoot.id });
	return { ok: true, shoot: made.shoot };
}
