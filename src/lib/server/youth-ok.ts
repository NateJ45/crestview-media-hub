// The youth OK-to-post list over D1 (tables `youth_ok`, `youth_ok_posts`, migration 0124;
// docs/REFERENCE.md "Social desk", youth account). The rules are in #lib/youth-ok.ts.
//
// Never cross: only social.youth.oversee pages read the list (youth approvers, coordinators,
// admins), only social.youth.approve changes it, and a youth creator never learns who is or is
// not on it. Nothing here feeds search, notices, exports or any other page: For you and Needs
// you get counts only (`youthQueue` in social-youth.ts). Audit rows carry the reference, never a
// name. Nothing is deleted: entries are ended, links removed.
//
// These helpers do not check who is asking: routes call requireCan and requireYouthOn first.
import { audit } from './db.js';
import { cleanFirstName, isEndReason, isOkRef, newOkRef, type EndReason } from '#lib/youth-ok.js';

export interface OkEntry {
	/** The hub's reference, written on the paper form ("Y-7KQ3"). */
	id: string;
	firstName: string;
	recordedBy: string;
	recordedAt: string;
	ended: { by: string; at: string; reason: EndReason | null } | null;
	/** Youth posts this entry is picked on now. */
	posts: number;
}

interface OkRow {
	id: string;
	first_name: string;
	recorded_by: string;
	recorded_at: string;
	ended_by: string | null;
	ended_at: string | null;
	ended_reason: string | null;
	posts: number | null;
}

const toEntry = (r: OkRow): OkEntry => ({
	id: r.id,
	firstName: r.first_name,
	recordedBy: r.recorded_by,
	recordedAt: r.recorded_at,
	ended:
		r.ended_at && r.ended_by
			? {
					by: r.ended_by,
					at: r.ended_at,
					reason: isEndReason(r.ended_reason) ? r.ended_reason : null
				}
			: null,
	posts: r.posts ?? 0
});

const changed = (r: { meta?: { changes?: number } }) => (r.meta?.changes ?? 0) > 0;

/** The list, live entries first by first name, then ended ones newest first. */
export async function listOk(db: D1Database): Promise<OkEntry[]> {
	const { results } = await db
		.prepare(
			`SELECT o.*, (SELECT COUNT(*) FROM youth_ok_posts l JOIN social_posts p ON p.id = l.post_id
			   WHERE l.ok_id = o.id AND l.removed_at IS NULL AND p.archived_at IS NULL) AS posts
			 FROM youth_ok o
			 ORDER BY o.ended_at IS NOT NULL, CASE WHEN o.ended_at IS NULL THEN o.first_name END COLLATE NOCASE,
			   o.ended_at DESC`
		)
		.all<OkRow>();
	return results.map(toEntry);
}

export type OkWrite =
	{ ok: true; entry: OkEntry } | { ok: false; problem: 'name' | 'missing' | 'ended' | 'reason' };

async function getOk(db: D1Database, id: string): Promise<OkEntry | null> {
	if (!isOkRef(id)) return null;
	const r = await db
		.prepare(`SELECT *, 0 AS posts FROM youth_ok WHERE id = ?`)
		.bind(id)
		.first<OkRow>();
	return r ? toEntry(r) : null;
}

/** Record that a guardian's permission is on file for a young person (approvers). */
export async function addOk(
	db: D1Database,
	firstName: unknown,
	by: string,
	now = new Date(),
	ref: () => string = newOkRef
): Promise<OkWrite> {
	const name = cleanFirstName(firstName);
	if (!name) return { ok: false, problem: 'name' };
	const at = now.toISOString();
	// A fresh reference; a clash (one in a million) just tries again.
	for (let i = 0; i < 8; i++) {
		const id = ref();
		const r = await db
			.prepare(
				`INSERT OR IGNORE INTO youth_ok (id, first_name, recorded_by, recorded_at) VALUES (?, ?, ?, ?)`
			)
			.bind(id, name, by, at)
			.run();
		if (changed(r)) {
			await audit(db, by, 'youth.ok.add', { id });
			return { ok: true, entry: (await getOk(db, id))! };
		}
	}
	return { ok: false, problem: 'missing' };
}

/** End an entry (never deleted): permission taken back, left the group, or a mistake. */
export async function endOk(
	db: D1Database,
	id: string,
	reason: unknown,
	by: string,
	now = new Date()
): Promise<OkWrite> {
	if (!isEndReason(reason)) return { ok: false, problem: 'reason' };
	if (!isOkRef(id)) return { ok: false, problem: 'missing' };
	const r = await db
		.prepare(
			`UPDATE youth_ok SET ended_by = ?, ended_at = ?, ended_reason = ?
			 WHERE id = ? AND ended_at IS NULL`
		)
		.bind(by, now.toISOString(), reason, id)
		.run();
	if (!changed(r)) return { ok: false, problem: (await getOk(db, id)) ? 'ended' : 'missing' };
	await audit(db, by, 'youth.ok.end', { id, reason });
	return { ok: true, entry: (await getOk(db, id))! };
}

// ---------- who is in a youth post ----------

export interface PostPerson {
	id: string;
	firstName: string;
	/** Picked on this post. */
	linked: boolean;
	/** No longer on the list (shown only when still picked, so it can be taken off). */
	ended: boolean;
}

/** The approver's choices for one post: every live entry, plus ended ones still picked. */
export async function postPeople(db: D1Database, postId: string): Promise<PostPerson[]> {
	const { results } = await db
		.prepare(
			`SELECT o.id, o.first_name, o.ended_at,
			   EXISTS (SELECT 1 FROM youth_ok_posts l WHERE l.ok_id = o.id AND l.post_id = ? AND l.removed_at IS NULL) AS linked
			 FROM youth_ok o ORDER BY o.first_name COLLATE NOCASE, o.id`
		)
		.bind(postId)
		.all<{ id: string; first_name: string; ended_at: string | null; linked: number }>();
	return results
		.filter((r) => !r.ended_at || r.linked)
		.map((r) => ({ id: r.id, firstName: r.first_name, linked: !!r.linked, ended: !!r.ended_at }));
}

/** How many people picked on this post are no longer on the list. */
export async function endedLinks(db: D1Database, postId: string): Promise<number> {
	const r = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM youth_ok_posts l JOIN youth_ok o ON o.id = l.ok_id
			 WHERE l.post_id = ? AND l.removed_at IS NULL AND o.ended_at IS NOT NULL`
		)
		.bind(postId)
		.first<{ n: number }>();
	return r?.n ?? 0;
}

export type PeopleWrite =
	{ ok: true; linked: number } | { ok: false; problem: 'missing' | 'ended' };

/**
 * Set who can be recognised in a youth post (approvers): the picked references become the live
 * links, any other live link is removed. Only live entries can be picked. The card must be a
 * youth card that is not archived.
 */
export async function setPostPeople(
	db: D1Database,
	postId: string,
	picked: readonly string[],
	by: string,
	now = new Date()
): Promise<PeopleWrite> {
	const post = await db
		.prepare(
			`SELECT id FROM social_posts WHERE id = ? AND account = 'youth' AND archived_at IS NULL`
		)
		.bind(postId)
		.first();
	if (!post) return { ok: false, problem: 'missing' };
	const want = [...new Set(picked.filter(isOkRef))];
	const live = new Set(
		(
			await db.prepare(`SELECT id FROM youth_ok WHERE ended_at IS NULL`).all<{ id: string }>()
		).results.map((r) => r.id)
	);
	const current = await postPeople(db, postId);
	// A newly picked entry must be live; one already picked may stay picked while ended only if
	// it is being taken off (ended entries cannot be kept).
	if (want.some((id) => !live.has(id))) return { ok: false, problem: 'ended' };
	const at = now.toISOString();
	const linkedNow = new Set(current.filter((c) => c.linked).map((c) => c.id));
	const add = want.filter((id) => !linkedNow.has(id));
	const drop = [...linkedNow].filter((id) => !want.includes(id));
	const stmts = [
		...add.map((id) =>
			db
				.prepare(
					`INSERT OR IGNORE INTO youth_ok_posts (post_id, ok_id, added_by, added_at) VALUES (?, ?, ?, ?)`
				)
				.bind(postId, id, by, at)
		),
		...drop.map((id) =>
			db
				.prepare(
					`UPDATE youth_ok_posts SET removed_by = ?, removed_at = ?
					 WHERE post_id = ? AND ok_id = ? AND removed_at IS NULL`
				)
				.bind(by, at, postId, id)
		)
	];
	if (stmts.length) {
		await db.batch(stmts);
		await audit(db, by, 'youth.ok.people', { id: postId, added: add.length, removed: drop.length });
	}
	return { ok: true, linked: want.length };
}

/** Posted youth cards (not taken down) that still pick someone no longer on the list. */
export async function postedWithEnded(db: D1Database): Promise<number> {
	const r = await db
		.prepare(
			`SELECT COUNT(DISTINCT p.id) AS n FROM social_posts p
			 JOIN youth_ok_posts l ON l.post_id = p.id AND l.removed_at IS NULL
			 JOIN youth_ok o ON o.id = l.ok_id AND o.ended_at IS NOT NULL
			 WHERE p.account = 'youth' AND p.state = 'posted' AND p.taken_down_at IS NULL
			   AND p.archived_at IS NULL`
		)
		.first<{ n: number }>();
	return r?.n ?? 0;
}
