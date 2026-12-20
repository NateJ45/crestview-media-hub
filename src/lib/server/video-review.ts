// Video review (D1: video_reviews, video_versions, video_comments; migration 0150). App-owned:
// nothing goes to the Sheet and nobody is emailed or pushed. A review is a title with versions,
// each a library video; reviewers leave plain-text comments pinned to a moment, reply, resolve,
// and a leader marks the newest version Approved or Needs changes.
//
// The person is ALWAYS passed in from `locals` (a person key plus a first name), never read from a
// form. Archive, never delete: a comment taken back and a review put away set archived_at.
// Audit rows carry ids only. Comments are never indexed by search and never sent to a model.
import { audit } from './db.js';
import { getMedia, isVideo } from './media.js';
import {
	REVIEW_LIMITS,
	cleanBody,
	cleanTimes,
	standing,
	type Decision,
	type Review,
	type ReviewComment,
	type ReviewProblem,
	type ReviewVersion
} from '#lib/video-review.js';

export interface Person {
	/** personKey(locals): a rota name or guest:<id>. */
	key: string;
	/** The first name shown to others. */
	first: string;
}

export type Write<T = object> = ({ ok: true } & T) | { ok: false; problem: ReviewProblem };

const newId = (prefix: string) => `${prefix}${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

interface ReviewRow {
	id: string;
	title: string;
	note: string;
	created_at: string;
	updated_at: string;
}
interface VersionRow {
	id: string;
	review_id: string;
	n: number;
	media_id: string;
	note: string;
	created_at: string;
	decision: string;
	decided_by: string | null;
	decided_at: string | null;
}
interface CommentRow {
	id: string;
	version_id: string;
	parent_id: string | null;
	author: string;
	author_first: string;
	at_ms: number | null;
	end_ms: number | null;
	body: string;
	created_at: string;
	resolved_at: string | null;
}

const toVersion = (r: VersionRow): ReviewVersion => ({
	id: r.id,
	reviewId: r.review_id,
	n: r.n,
	mediaId: r.media_id,
	note: r.note,
	createdAt: r.created_at,
	decision: r.decision as Decision,
	decidedBy: r.decided_by ? (r.decided_by.split(/\s+/)[0] ?? r.decided_by) : null,
	decidedAt: r.decided_at
});

const toReview = (r: ReviewRow, versions: ReviewVersion[]): Review => ({
	id: r.id,
	title: r.title,
	note: r.note,
	createdAt: r.created_at,
	updatedAt: r.updated_at,
	versions
});

/** Live reviews, newest activity first, each with its live versions (v1 first). */
export async function listReviews(db: D1Database): Promise<Review[]> {
	const [reviews, versions] = await Promise.all([
		db
			.prepare(
				`SELECT id, title, note, created_at, updated_at FROM video_reviews
				 WHERE archived_at IS NULL ORDER BY updated_at DESC`
			)
			.all<ReviewRow>(),
		db
			.prepare(
				`SELECT id, review_id, n, media_id, note, created_at, decision, decided_by, decided_at
				 FROM video_versions WHERE archived_at IS NULL ORDER BY review_id, n`
			)
			.all<VersionRow>()
	]);
	const by = new Map<string, ReviewVersion[]>();
	for (const v of versions.results) {
		const list = by.get(v.review_id) ?? [];
		list.push(toVersion(v));
		by.set(v.review_id, list);
	}
	return reviews.results.map((r) => toReview(r, by.get(r.id) ?? []));
}

export async function getReview(db: D1Database, id: string): Promise<Review | null> {
	const r = await db
		.prepare(
			`SELECT id, title, note, created_at, updated_at FROM video_reviews
			 WHERE id = ? AND archived_at IS NULL`
		)
		.bind(id)
		.first<ReviewRow>();
	if (!r) return null;
	const { results } = await db
		.prepare(
			`SELECT id, review_id, n, media_id, note, created_at, decision, decided_by, decided_at
			 FROM video_versions WHERE review_id = ? AND archived_at IS NULL ORDER BY n`
		)
		.bind(id)
		.all<VersionRow>();
	return toReview(r, results.map(toVersion));
}

/** Open (unresolved) top-level comment counts per version id. */
export async function openCounts(db: D1Database): Promise<Map<string, number>> {
	const { results } = await db
		.prepare(
			`SELECT version_id, COUNT(*) AS n FROM video_comments
			 WHERE parent_id IS NULL AND resolved_at IS NULL AND archived_at IS NULL
			 GROUP BY version_id`
		)
		.all<{ version_id: string; n: number }>();
	return new Map(results.map((r) => [r.version_id, r.n]));
}

async function videoInfo(
	db: D1Database,
	mediaId: string
): Promise<{ ok: true; durationMs: number | null } | { ok: false; problem: ReviewProblem }> {
	const m = await getMedia(db, mediaId);
	if (!m || m.status !== 'active') return { ok: false, problem: 'missing' };
	if (!isVideo(m)) return { ok: false, problem: 'not-video' };
	return { ok: true, durationMs: m.duration ? Math.round(m.duration * 1000) : null };
}

/** Start a review: its title, what to look for, and version 1 (a library video). */
export async function createReview(
	db: D1Database,
	input: { title: string; note?: string; mediaId: string; versionNote?: string },
	by: Person,
	now = new Date()
): Promise<Write<{ id: string }>> {
	const title = cleanBody(input.title, REVIEW_LIMITS.title).replace(/\s+/g, ' ');
	if (!title) return { ok: false, problem: 'no-title' };
	const v = await videoInfo(db, input.mediaId);
	if (!v.ok) return v;
	const id = newId('rv');
	const at = now.toISOString();
	await db.batch([
		db
			.prepare(
				`INSERT INTO video_reviews (id, title, note, created_by, created_at, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?)`
			)
			.bind(id, title, cleanBody(input.note, REVIEW_LIMITS.note), by.key, at, at),
		db
			.prepare(
				`INSERT INTO video_versions (id, review_id, n, media_id, note, created_by, created_at)
				 VALUES (?, ?, 1, ?, ?, ?, ?)`
			)
			.bind(
				newId('vv'),
				id,
				input.mediaId,
				cleanBody(input.versionNote, REVIEW_LIMITS.versionNote),
				by.key,
				at
			)
	]);
	await audit(db, by.key, 'review-create', { id });
	return { ok: true, id };
}

/** Add the next version (v2, v3...) to a review. */
export async function addVersion(
	db: D1Database,
	reviewId: string,
	input: { mediaId: string; note?: string },
	by: Person,
	now = new Date()
): Promise<Write<{ versionId: string; n: number }>> {
	const review = await getReview(db, reviewId);
	if (!review) return { ok: false, problem: 'missing' };
	const v = await videoInfo(db, input.mediaId);
	if (!v.ok) return v;
	const n = Math.max(0, ...review.versions.map((x) => x.n)) + 1;
	const versionId = newId('vv');
	const at = now.toISOString();
	await db.batch([
		db
			.prepare(
				`INSERT INTO video_versions (id, review_id, n, media_id, note, created_by, created_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				versionId,
				reviewId,
				n,
				input.mediaId,
				cleanBody(input.note, REVIEW_LIMITS.versionNote),
				by.key,
				at
			),
		db.prepare(`UPDATE video_reviews SET updated_at = ? WHERE id = ?`).bind(at, reviewId)
	]);
	await audit(db, by.key, 'review-version', { id: reviewId, version: n });
	return { ok: true, versionId, n };
}

/** Put a review away (archive); its versions and comments stay. */
export async function archiveReview(db: D1Database, id: string, by: Person, now = new Date()) {
	const r = await db
		.prepare(
			`UPDATE video_reviews SET archived_at = ?, archived_by = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), by.key, id)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by.key, 'review-archive', { id });
	return true;
}

// ---------- comments ----------

/** The live comments on a version. `me` marks the viewer's own; authors show first names only. */
export async function listComments(
	db: D1Database,
	versionId: string,
	me: string
): Promise<ReviewComment[]> {
	const { results } = await db
		.prepare(
			`SELECT id, version_id, parent_id, author, author_first, at_ms, end_ms, body, created_at,
			        resolved_at
			 FROM video_comments WHERE version_id = ? AND archived_at IS NULL ORDER BY created_at, id`
		)
		.bind(versionId)
		.all<CommentRow>();
	return results.map((c) => ({
		id: c.id,
		versionId: c.version_id,
		parentId: c.parent_id,
		who: c.author_first,
		mine: !!me && c.author === me,
		atMs: c.at_ms,
		endMs: c.end_ms,
		body: c.body,
		createdAt: c.created_at,
		resolved: !!c.resolved_at
	}));
}

interface VersionCtx {
	id: string;
	n: number;
	reviewId: string;
	mediaId: string;
}

async function liveVersion(db: D1Database, versionId: string): Promise<VersionCtx | null> {
	const r = await db
		.prepare(
			`SELECT v.id, v.n, v.review_id, v.media_id FROM video_versions v
			 JOIN video_reviews r ON r.id = v.review_id
			 WHERE v.id = ? AND v.archived_at IS NULL AND r.archived_at IS NULL`
		)
		.bind(versionId)
		.first<{ id: string; n: number; review_id: string; media_id: string }>();
	return r ? { id: r.id, n: r.n, reviewId: r.review_id, mediaId: r.media_id } : null;
}

/**
 * Add a comment (a time, or a time range, or none) or a reply (`parentId`, no time of its own).
 * Plain text only.
 */
export async function addComment(
	db: D1Database,
	versionId: string,
	input: { body: unknown; atMs?: unknown; endMs?: unknown; parentId?: string | null },
	by: Person,
	now = new Date()
): Promise<Write<{ id: string }>> {
	const body = cleanBody(input.body);
	if (!body) return { ok: false, problem: 'no-body' };
	const v = await liveVersion(db, versionId);
	if (!v) return { ok: false, problem: 'missing' };
	let atMs: number | null = null;
	let endMs: number | null = null;
	if (input.parentId) {
		const parent = await db
			.prepare(
				`SELECT id FROM video_comments
				 WHERE id = ? AND version_id = ? AND parent_id IS NULL AND archived_at IS NULL`
			)
			.bind(input.parentId, versionId)
			.first();
		if (!parent) return { ok: false, problem: 'missing' };
	} else {
		const info = await videoInfo(db, v.mediaId);
		const t = cleanTimes(input.atMs, input.endMs, info.ok ? info.durationMs : null);
		if (!t.ok) return t;
		atMs = t.atMs;
		endMs = t.endMs;
	}
	const id = newId('rc');
	const at = now.toISOString();
	await db.batch([
		db
			.prepare(
				`INSERT INTO video_comments (id, version_id, parent_id, author, author_first, at_ms, end_ms,
				   body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				id,
				versionId,
				input.parentId ?? null,
				by.key,
				by.first.slice(0, 40),
				atMs,
				endMs,
				body,
				at
			),
		db.prepare(`UPDATE video_reviews SET updated_at = ? WHERE id = ?`).bind(at, v.reviewId)
	]);
	await audit(db, by.key, 'review-comment', { id, version: versionId });
	return { ok: true, id };
}

/** Resolve or reopen a top-level comment. Anyone on the review may. */
export async function setResolved(
	db: D1Database,
	commentId: string,
	resolved: boolean,
	by: Person,
	now = new Date()
): Promise<Write> {
	const c = await db
		.prepare(
			`SELECT c.id, c.version_id FROM video_comments c
			 JOIN video_versions v ON v.id = c.version_id AND v.archived_at IS NULL
			 JOIN video_reviews r ON r.id = v.review_id AND r.archived_at IS NULL
			 WHERE c.id = ? AND c.parent_id IS NULL AND c.archived_at IS NULL`
		)
		.bind(commentId)
		.first<{ id: string }>();
	if (!c) return { ok: false, problem: 'missing' };
	await db
		.prepare(`UPDATE video_comments SET resolved_at = ?, resolved_by = ? WHERE id = ?`)
		.bind(resolved ? now.toISOString() : null, resolved ? by.key : null, commentId)
		.run();
	await audit(db, by.key, resolved ? 'review-resolve' : 'review-reopen', { id: commentId });
	return { ok: true };
}

/** Take a comment back (archive it and its replies). Its author, or a leader (`leader`). */
export async function retractComment(
	db: D1Database,
	commentId: string,
	by: Person,
	leader: boolean,
	now = new Date()
): Promise<Write> {
	const c = await db
		.prepare(`SELECT author FROM video_comments WHERE id = ? AND archived_at IS NULL`)
		.bind(commentId)
		.first<{ author: string }>();
	if (!c || (c.author !== by.key && !leader)) return { ok: false, problem: 'missing' };
	await db
		.prepare(`UPDATE video_comments SET archived_at = ? WHERE id = ? OR parent_id = ?`)
		.bind(now.toISOString(), commentId, commentId)
		.run();
	await audit(db, by.key, 'review-retract', { id: commentId });
	return { ok: true };
}

// ---------- the decision ----------

/**
 * Mark the NEWEST version Approved or Needs changes, or take the answer back (pending). The route
 * checks `reviews.approve`; an older version never changes (add a new version instead).
 */
export async function decide(
	db: D1Database,
	versionId: string,
	decision: Decision,
	by: Person,
	now = new Date()
): Promise<Write> {
	const v = await liveVersion(db, versionId);
	if (!v) return { ok: false, problem: 'missing' };
	const { n: top } = (await db
		.prepare(`SELECT MAX(n) AS n FROM video_versions WHERE review_id = ? AND archived_at IS NULL`)
		.bind(v.reviewId)
		.first<{ n: number }>())!;
	if (v.n !== top) return { ok: false, problem: 'not-latest' };
	const at = now.toISOString();
	await db.batch([
		db
			.prepare(
				`UPDATE video_versions SET decision = ?, decided_by = ?, decided_at = ? WHERE id = ?`
			)
			.bind(
				decision,
				decision === 'pending' ? null : by.key,
				decision === 'pending' ? null : at,
				versionId
			),
		db.prepare(`UPDATE video_reviews SET updated_at = ? WHERE id = ?`).bind(at, v.reviewId)
	]);
	await audit(db, by.key, 'review-decide', { id: versionId, decision });
	return { ok: true };
}

// ---------- links to the rest of the hub ----------

export interface MediaReview {
	reviewId: string;
	title: string;
	version: number;
	decision: Decision;
}

/**
 * For the social desk: the review (if any) each of these library videos is a version of, with that
 * version's answer. Only the newest version of a live review counts. Never used for anything the
 * public sees, and it never loosens `safetyOf`.
 */
export async function reviewsForMedia(
	db: D1Database,
	mediaIds: readonly string[]
): Promise<Map<string, MediaReview>> {
	const out = new Map<string, MediaReview>();
	if (!mediaIds.length) return out;
	const marks = mediaIds.map(() => '?').join(',');
	const { results } = await db
		.prepare(
			`SELECT v.media_id, v.review_id, v.n, v.decision, r.title FROM video_versions v
			 JOIN video_reviews r ON r.id = v.review_id AND r.archived_at IS NULL
			 WHERE v.media_id IN (${marks}) AND v.archived_at IS NULL
			   AND v.n = (SELECT MAX(n) FROM video_versions x
			              WHERE x.review_id = v.review_id AND x.archived_at IS NULL)`
		)
		.bind(...mediaIds)
		.all<{ media_id: string; review_id: string; n: number; decision: string; title: string }>();
	for (const r of results)
		out.set(r.media_id, {
			reviewId: r.review_id,
			title: r.title,
			version: r.n,
			decision: r.decision as Decision
		});
	return out;
}

/** True when this library video is a live review's version (the media route serves it to
 *  `reviews.read` people: it needs no release because it is signed-in only). */
export async function isReviewVideo(db: D1Database, mediaId: string): Promise<boolean> {
	const r = await db
		.prepare(
			`SELECT 1 AS ok FROM video_versions v
			 JOIN video_reviews r ON r.id = v.review_id AND r.archived_at IS NULL
			 WHERE v.media_id = ? AND v.archived_at IS NULL LIMIT 1`
		)
		.bind(mediaId)
		.first();
	return !!r;
}

/** Where a review stands: the newest version's answer. */
export const reviewStanding = (r: Review): Decision => standing(r.versions);

// ---------- For you ----------

export interface ReviewNotice {
	key: string;
	kind: 'comments' | 'decision';
	reviewId: string;
	title: string;
	version: number;
	at: string;
	count: number;
	decision?: Decision;
}

/**
 * What happened to the versions THIS person added: comments from others (counted, never quoted)
 * and a leader's answer. Recent only. Hub only: no push, no email, and never who commented.
 */
export async function noticesFor(
	db: D1Database,
	me: string,
	since: string
): Promise<ReviewNotice[]> {
	if (!me) return [];
	const out: ReviewNotice[] = [];
	const commentsP = db
		.prepare(
			`SELECT v.id AS vid, v.n, v.review_id, r.title, COUNT(c.id) AS n_comments,
			        MAX(c.created_at) AS last_at
			 FROM video_versions v
			 JOIN video_reviews r ON r.id = v.review_id AND r.archived_at IS NULL
			 JOIN video_comments c ON c.version_id = v.id AND c.archived_at IS NULL
			 WHERE v.created_by = ? AND v.archived_at IS NULL AND c.author <> ? AND c.created_at >= ?
			 GROUP BY v.id ORDER BY last_at DESC LIMIT 10`
		)
		.bind(me, me, since)
		.all<{
			vid: string;
			n: number;
			review_id: string;
			title: string;
			n_comments: number;
			last_at: string;
		}>();
	const decidedP = db
		.prepare(
			`SELECT v.id AS vid, v.n, v.review_id, r.title, v.decision, v.decided_at
			 FROM video_versions v JOIN video_reviews r ON r.id = v.review_id AND r.archived_at IS NULL
			 WHERE v.created_by = ? AND v.archived_at IS NULL AND v.decision <> 'pending'
			   AND v.decided_at >= ? AND v.decided_by <> ?
			 ORDER BY v.decided_at DESC LIMIT 10`
		)
		.bind(me, since, me)
		.all<{
			vid: string;
			n: number;
			review_id: string;
			title: string;
			decision: string;
			decided_at: string;
		}>();
	const [comments, decided] = await Promise.all([commentsP, decidedP]);
	for (const r of comments.results)
		out.push({
			key: `review-comments:${r.vid}:${r.n_comments}`,
			kind: 'comments',
			reviewId: r.review_id,
			title: r.title,
			version: r.n,
			at: r.last_at,
			count: r.n_comments
		});
	for (const r of decided.results)
		out.push({
			key: `review-decision:${r.vid}:${r.decision}:${r.decided_at}`,
			kind: 'decision',
			reviewId: r.review_id,
			title: r.title,
			version: r.n,
			at: r.decided_at,
			count: 0,
			decision: r.decision as Decision
		});
	return out;
}
