// The youth account's writes on the social desk (docs/REFERENCE.md "Social desk", youth account). Cards
// live in social_posts with account = 'youth' (migration 0117). App-owned: nothing goes to the
// Sheet, nobody is emailed or pushed, nothing is deleted. Every write is audited and is a
// guarded UPDATE that names the state it is leaving, and every function here refuses a card
// whose account is not youth. The person is the caller's rota name, never a form field.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'social.youth.make')
// or 'social.youth.approve' and requireYouthOn(db).
import { audit } from './db.js';
import { getPost, safetyOf } from './social.js';
import { getSocialLists } from './social-lists.js';
import { endedLinks, postedWithEnded } from './youth-ok.js';
import { youthAccountOn } from './hub-settings.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import {
	cleanChangeNote,
	isTakedownReason,
	youthMoveCheck,
	type YouthMoveProblem
} from '#lib/social-youth.js';
import { isState, type PostState, type SafeProblem, type SocialPost } from '#lib/social.js';

async function youthPost(db: D1Database, id: string): Promise<SocialPost | null> {
	const p = await getPost(db, id);
	return p && p.account === 'youth' ? p : null;
}

const changed = (r: { meta?: { changes?: number } }) => (r.meta?.changes ?? 0) > 0;

/** Everything that stands between a youth card and Ready to post / Posted. */
export interface YouthSafety {
	/** Pictures that are not cleared (the same check as Main). */
	media: SafeProblem[];
	checklistDone: boolean;
	/** The approver's tick holds and nobody picked on the post has left the OK-to-post list. */
	peopleChecked: boolean;
	/** People picked on the post who are no longer on the OK-to-post list (approvers see why). */
	listEnded: number;
	/** All three clear. */
	ok: boolean;
}

/**
 * The youth safe-to-post check: `safetyOf` (isPublicReady plus the social under-18 hold), the
 * youth checklist fully ticked, and an approver's "People checked" tick that still holds: a
 * person picked from the OK-to-post list whose entry has since ended undoes it (youth-ok.ts).
 */
export async function youthSafety(db: D1Database, post: SocialPost): Promise<YouthSafety> {
	const [media, lists, listEnded] = await Promise.all([
		safetyOf(db, post.media),
		getSocialLists(db),
		endedLinks(db, post.id)
	]);
	const checklistDone = lists.youthCheck.every((s) => post.ticks.includes(s.id));
	const peopleChecked = post.peopleCheckedAt !== null && listEnded === 0;
	return {
		media,
		checklistDone,
		peopleChecked,
		listEnded,
		ok: !media.length && checklistDone && peopleChecked
	};
}

export type YouthMoveOutcome =
	{ ok: true; post: SocialPost } | { ok: false; problem: YouthMoveProblem; safety?: SafeProblem[] };

/** Move a youth card one step (`approve` = the caller can `social.youth.approve`). */
export async function moveYouthPost(
	db: D1Database,
	id: string,
	to: unknown,
	by: string,
	approve: boolean,
	now = new Date()
): Promise<YouthMoveOutcome> {
	const p = await youthPost(db, id);
	if (!p) return { ok: false, problem: 'missing' };
	if (!isState(to)) return { ok: false, problem: 'not-allowed' };
	const forward = to === 'ready' || to === 'posted';
	const sf = forward ? await youthSafety(db, p) : null;
	const problem = youthMoveCheck(p.state, to, {
		approve,
		safe: !sf || sf.media.length === 0,
		peopleChecked: sf?.peopleChecked ?? true,
		checklistDone: sf?.checklistDone ?? true
	});
	if (problem)
		return { ok: false, problem, ...(problem === 'not-safe' && sf ? { safety: sf.media } : {}) };
	// An approved card stays approved only while its checklist and people check still hold.
	if (to === 'posted' && sf && !sf.checklistDone) return { ok: false, problem: 'checklist' };
	if (to === 'posted' && sf && !sf.peopleChecked) return { ok: false, problem: 'people' };
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE social_posts SET state = ?,
			 posted_at = CASE WHEN ? = 'posted' THEN ? ELSE NULL END,
			 posted_by = CASE WHEN ? = 'posted' THEN ? ELSE NULL END,
			 approved_at = CASE WHEN ? = 'ready' AND state = 'making' THEN ? WHEN ? = 'making' THEN NULL ELSE approved_at END,
			 approved_by = CASE WHEN ? = 'ready' AND state = 'making' THEN ? WHEN ? = 'making' THEN NULL ELSE approved_by END,
			 check_asked_at = CASE WHEN ? IN ('ready', 'posted') THEN check_asked_at ELSE NULL END,
			 check_asked_by = CASE WHEN ? IN ('ready', 'posted') THEN check_asked_by ELSE NULL END,
			 updated_by = ?, updated_at = ?
			 WHERE id = ? AND state = ? AND account = 'youth' AND archived_at IS NULL`
		)
		.bind(to, to, at, to, by, to, at, to, to, by, to, to, to, by, at, id, p.state)
		.run();
	if (!changed(r)) return { ok: false, problem: 'missing' };
	await audit(db, by, 'social.youth.move', { id, from: p.state, to });
	const post = await getPost(db, id);
	return post ? { ok: true, post } : { ok: false, problem: 'missing' };
}

export type YouthWrite = { ok: true; post: SocialPost } | { ok: false; problem: string };

const done = async (db: D1Database, id: string): Promise<YouthWrite> => {
	const post = await getPost(db, id);
	return post ? { ok: true, post } : { ok: false, problem: 'missing' };
};

/** "Ask for a check": a Being made card tells the approvers it is ready to look at. */
export async function askForCheck(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<YouthWrite> {
	const p = await youthPost(db, id);
	if (!p) return { ok: false, problem: 'missing' };
	if (p.state !== 'making') return { ok: false, problem: 'not-making' };
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE social_posts SET check_asked_at = ?, check_asked_by = ?, change_note = '',
			 updated_by = ?, updated_at = ?
			 WHERE id = ? AND state = 'making' AND account = 'youth' AND archived_at IS NULL`
		)
		.bind(at, by, by, at, id)
		.run();
	if (!changed(r)) return { ok: false, problem: 'missing' };
	await audit(db, by, 'social.youth.ask', { id });
	return done(db, id);
}

/**
 * "Needs a change" (approver): Ready, or Being made with a check asked, goes back to Being made
 * with a short note. It clears the request for a check and the approval.
 */
export async function needsChange(
	db: D1Database,
	id: string,
	note: unknown,
	by: string,
	now = new Date()
): Promise<YouthWrite> {
	const clean = cleanChangeNote(note);
	if (!clean) return { ok: false, problem: 'note' };
	const p = await youthPost(db, id);
	if (!p) return { ok: false, problem: 'missing' };
	if (!(p.state === 'ready' || (p.state === 'making' && p.checkAskedAt))) {
		return { ok: false, problem: 'not-waiting' };
	}
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE social_posts SET state = 'making', change_note = ?,
			 check_asked_at = NULL, check_asked_by = NULL, approved_at = NULL, approved_by = NULL,
			 updated_by = ?, updated_at = ?
			 WHERE id = ? AND state = ? AND account = 'youth' AND archived_at IS NULL`
		)
		.bind(clean, by, at, id, p.state)
		.run();
	if (!changed(r)) return { ok: false, problem: 'missing' };
	await audit(db, by, 'social.youth.change', { id, from: p.state });
	return done(db, id);
}

/** "People checked" (approver): tick or untick that an adult looked at who is in the pictures. */
export async function setPeopleChecked(
	db: D1Database,
	id: string,
	on: boolean,
	by: string,
	now = new Date()
): Promise<YouthWrite> {
	const p = await youthPost(db, id);
	if (!p) return { ok: false, problem: 'missing' };
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE social_posts SET people_checked_at = ?, people_checked_by = ?,
			 updated_by = ?, updated_at = ?
			 WHERE id = ? AND account = 'youth' AND archived_at IS NULL`
		)
		.bind(on ? at : null, on ? by : null, by, at, id)
		.run();
	if (!changed(r)) return { ok: false, problem: 'missing' };
	await audit(db, by, on ? 'social.youth.people' : 'social.youth.unpeople', { id });
	return done(db, id);
}

/**
 * "Taken down" (approver): a Posted card was removed from the app. The card stays Posted and is
 * marked, with a reason from the short list; nothing is deleted, and it can be marked once.
 */
export async function takeDown(
	db: D1Database,
	id: string,
	reason: unknown,
	by: string,
	now = new Date()
): Promise<YouthWrite> {
	if (!isTakedownReason(reason)) return { ok: false, problem: 'reason' };
	const p = await youthPost(db, id);
	if (!p) return { ok: false, problem: 'missing' };
	if (p.state !== 'posted') return { ok: false, problem: 'not-posted' };
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE social_posts SET taken_down_at = ?, taken_down_by = ?, taken_down_reason = ?,
			 updated_by = ?, updated_at = ?
			 WHERE id = ? AND state = 'posted' AND taken_down_at IS NULL AND account = 'youth'
			 AND archived_at IS NULL`
		)
		.bind(at, by, reason, by, at, id)
		.run();
	if (!changed(r)) return { ok: false, problem: 'stale' };
	await audit(db, by, 'social.youth.takedown', { id, reason });
	return done(db, id);
}

/** A state a youth caller may ask to move to (checked again in `moveYouthPost`). */
export const asState = (v: unknown): PostState | null => (isState(v) ? v : null);

// ---------- the approver's queue (Needs you and For you) ----------

export interface YouthWaitingPost {
	id: string;
	title: string;
	/** The maker's first name (or whoever asked), never a full name. */
	from: string;
	askedAt: string;
}

export interface YouthQueue {
	/** Youth cards asking for a check, oldest ask first. */
	waiting: YouthWaitingPost[];
	/** Posted youth cards (not taken down) that pick someone no longer on the OK-to-post list. */
	endedPosted: number;
}

const firstName = (s: string | null) => (s ?? '').trim().split(/\s+/)[0] || 'Someone';

/**
 * What waits on a youth approver. Callers check social.youth.approve and the youth switch
 * (`youthQueueFor` does both). First names only; never pushed, never emailed.
 */
export async function youthQueue(db: D1Database): Promise<YouthQueue> {
	const [{ results }, endedPosted] = await Promise.all([
		db
			.prepare(
				`SELECT id, title, maker, check_asked_by, check_asked_at FROM social_posts
				 WHERE account = 'youth' AND state = 'making' AND check_asked_at IS NOT NULL
				   AND archived_at IS NULL
				 ORDER BY check_asked_at`
			)
			.all<{
				id: string;
				title: string;
				maker: string | null;
				check_asked_by: string | null;
				check_asked_at: string;
			}>(),
		postedWithEnded(db)
	]);
	return {
		waiting: results.map((r) => ({
			id: r.id,
			title: r.title,
			from: firstName(r.maker ?? r.check_asked_by),
			askedAt: r.check_asked_at
		})),
		endedPosted
	};
}

const NO_QUEUE: YouthQueue = { waiting: [], endedPosted: 0 };

/** The queue for one person: empty unless they can approve and the youth switch is on. */
export async function youthQueueFor(
	db: D1Database,
	roles: readonly AnyRole[]
): Promise<YouthQueue> {
	if (!can(roles, 'social.youth.approve') || !(await youthAccountOn(db))) return NO_QUEUE;
	return youthQueue(db);
}
