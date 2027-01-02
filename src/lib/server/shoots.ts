// The Creative team's shoot board (D1: shoots, shoot_claims; migration 0032). App-owned:
// nothing goes to the Sheet and nothing here emails anyone (the weekly email is creative-mail.ts). Coordinators post, edit and archive
// shoots (`shoots.manage`); volunteers claim a spot, give it back, and say they have uploaded
// (`shoots.read`). The person on a claim is ALWAYS `locals.rota`, never a form field.
// Archive, never delete: unclaiming sets archived_at on the claim row.
//
// A claim is one guarded INSERT (the shoot must be open and not past, and fewer live claims
// than `needs`), so two people racing for the last spot cannot both get it. One live claim per
// person per shoot is a partial unique index.
import { audit } from './db.js';
import {
	cleanShootInput,
	cleanUrl,
	jobsFor,
	type Shoot,
	type ShootClaim,
	type ShootJob,
	type ShootKind,
	type ShootProblem,
	type ShootStatus
} from '#lib/shoots.js';
import { cleanSituations } from '#lib/shot-list.js';
import { shootLine } from './chat-lines.js';

interface ShootRow {
	id: string;
	date: string;
	start: string;
	end_time: string | null;
	title: string;
	place: string;
	kind: string;
	needs: number;
	brief: string;
	album_url: string | null;
	upload_by: string | null;
	situations: string;
	status: string;
	created_by: string;
	created_at: string;
	updated_at: string;
}

interface ClaimRow {
	shoot_id: string;
	person: string;
	job: string;
	claimed_at: string;
	uploaded_at: string | null;
	upload_note: string | null;
}

const toClaim = (r: ClaimRow): ShootClaim => ({
	person: r.person,
	job: r.job as ShootJob,
	claimedAt: r.claimed_at,
	uploadedAt: r.uploaded_at,
	uploadNote: r.upload_note ?? ''
});

function toShoot(r: ShootRow, claims: ShootClaim[]): Shoot {
	return {
		id: r.id,
		date: r.date,
		start: r.start,
		endTime: r.end_time,
		title: r.title,
		place: r.place,
		kind: r.kind as ShootKind,
		needs: r.needs,
		brief: r.brief,
		albumUrl: r.album_url,
		uploadBy: r.upload_by,
		situations: cleanSituations(r.situations),
		status: r.status as ShootStatus,
		createdBy: r.created_by,
		createdAt: r.created_at,
		updatedAt: r.updated_at,
		claims
	};
}

/** Every shoot (archived ones only when asked), each with its live claims. Date order. */
export async function listShoots(
	db: D1Database,
	opts: { includeArchived?: boolean } = {}
): Promise<Shoot[]> {
	const [shoots, claims] = await Promise.all([
		db
			.prepare(
				`SELECT * FROM shoots ${opts.includeArchived ? '' : `WHERE status != 'archived'`} ORDER BY date, start`
			)
			.all<ShootRow>(),
		db
			.prepare(
				`SELECT shoot_id, person, job, claimed_at, uploaded_at, upload_note FROM shoot_claims
				 WHERE archived_at IS NULL ORDER BY claimed_at`
			)
			.all<ClaimRow>()
	]);
	const by = new Map<string, ShootClaim[]>();
	for (const c of claims.results) {
		const list = by.get(c.shoot_id) ?? [];
		list.push(toClaim(c));
		by.set(c.shoot_id, list);
	}
	return shoots.results.map((r) => toShoot(r, by.get(r.id) ?? []));
}

/** How many shoots are planned from today on: the Services list's "Shoots" row. */
export async function shootsAhead(db: D1Database, today: string): Promise<number> {
	const r = await db
		.prepare(`SELECT COUNT(*) AS n FROM shoots WHERE status = 'open' AND date >= ?`)
		.bind(today)
		.first<{ n: number }>();
	return r?.n ?? 0;
}

export async function getShoot(db: D1Database, id: string): Promise<Shoot | null> {
	const r = await db.prepare(`SELECT * FROM shoots WHERE id = ?`).bind(id).first<ShootRow>();
	if (!r) return null;
	const { results } = await db
		.prepare(
			`SELECT shoot_id, person, job, claimed_at, uploaded_at, upload_note FROM shoot_claims
			 WHERE shoot_id = ? AND archived_at IS NULL ORDER BY claimed_at`
		)
		.bind(id)
		.all<ClaimRow>();
	return toShoot(r, results.map(toClaim));
}

// ---------- coordinators ----------

export type ShootWrite =
	{ ok: true; shoot: Shoot } | { ok: false; problem: ShootProblem | 'missing' };

export async function createShoot(
	db: D1Database,
	raw: Record<string, unknown>,
	by: string,
	now = new Date()
): Promise<ShootWrite> {
	const c = cleanShootInput(raw);
	if (!c.ok) return c;
	const i = c.input;
	const id = crypto.randomUUID();
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO shoots (id, date, start, end_time, title, place, kind, needs, brief, album_url, upload_by, situations, status, created_by, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`
		)
		.bind(
			id,
			i.date,
			i.start,
			i.endTime,
			i.title,
			i.place,
			i.kind,
			i.needs,
			i.brief,
			i.albumUrl,
			i.uploadBy,
			i.situations.join(','),
			by,
			at,
			at
		)
		.run();
	await audit(db, by, 'shoot.create', { id, title: i.title, date: i.date });
	await shootLine(db, { id, title: i.title, date: i.date }, now);
	return { ok: true, shoot: (await getShoot(db, id))! };
}

/** `seen` is the `updatedAt` the form was filled from: a newer change refuses the save ('stale'). */
export async function updateShoot(
	db: D1Database,
	id: string,
	raw: Record<string, unknown>,
	by: string,
	now = new Date(),
	seen?: string
): Promise<ShootWrite | { ok: false; problem: 'stale' }> {
	if (!(await getShoot(db, id))) return { ok: false, problem: 'missing' };
	const c = cleanShootInput(raw);
	if (!c.ok) return c;
	const i = c.input;
	const r = await db
		.prepare(
			`UPDATE shoots SET date = ?, start = ?, end_time = ?, title = ?, place = ?, kind = ?, needs = ?,
			 brief = ?, album_url = ?, upload_by = ?, situations = ?, updated_at = ?
			 WHERE id = ? AND updated_at = ifnull(?, updated_at)`
		)
		.bind(
			i.date,
			i.start,
			i.endTime,
			i.title,
			i.place,
			i.kind,
			i.needs,
			i.brief,
			i.albumUrl,
			i.uploadBy,
			i.situations.join(','),
			now.toISOString(),
			id,
			seen ?? null
		)
		.run();
	if (!r.meta.changes) return { ok: false, problem: 'stale' };
	await audit(db, by, 'shoot.update', { id });
	return { ok: true, shoot: (await getShoot(db, id))! };
}

/** open, done or archived. Archive is the only way a shoot goes away; nothing is deleted. */
export async function setShootStatus(
	db: D1Database,
	id: string,
	status: ShootStatus,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE shoots SET status = ?, updated_at = ? WHERE id = ?`)
		.bind(status, now.toISOString(), id)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, `shoot.${status === 'archived' ? 'archive' : status}`, { id });
	return true;
}

// ---------- volunteers (the person is always locals.rota) ----------

export type ClaimOutcome =
	| { ok: true; shoot: Shoot }
	| { ok: false; reason: 'missing' | 'closed' | 'past' | 'full' | 'already' | 'job' };

export const CLAIM_WORDS: Record<Exclude<ClaimOutcome, { ok: true }>['reason'], string> = {
	missing: 'That shoot is not on the board any more.',
	closed: 'That shoot is closed.',
	past: 'That shoot has already happened.',
	full: 'Someone just took the last spot. Check back, or ask a leader.',
	already: 'You already have a spot on this shoot.',
	job: 'Pick photo or video for this shoot.'
};

/**
 * Take a spot. `job` is needed only for a "both" shoot (otherwise the shoot's kind). Refused
 * when the shoot is closed or past, full, or the person already has a live claim.
 */
export async function claimShoot(
	db: D1Database,
	shootId: string,
	person: string,
	job: string | null,
	today: string,
	now = new Date()
): Promise<ClaimOutcome> {
	const s = await getShoot(db, shootId);
	if (!s) return { ok: false, reason: 'missing' };
	if (s.status !== 'open') return { ok: false, reason: 'closed' };
	if (s.date < today) return { ok: false, reason: 'past' };
	if (s.claims.some((c) => c.person === person)) return { ok: false, reason: 'already' };
	const allowed = jobsFor(s.kind);
	const chosen = s.kind === 'both' ? job : s.kind;
	if (!chosen || !allowed.includes(chosen as ShootJob)) return { ok: false, reason: 'job' };
	// One statement: the spot is taken only if one is still free and the shoot still open.
	const r = await db
		.prepare(
			`INSERT INTO shoot_claims (shoot_id, person, job, claimed_at)
			 SELECT ?1, ?2, ?3, ?4 WHERE
			   (SELECT status FROM shoots WHERE id = ?1) = 'open'
			   AND (SELECT date FROM shoots WHERE id = ?1) >= ?5
			   AND (SELECT COUNT(*) FROM shoot_claims WHERE shoot_id = ?1 AND archived_at IS NULL)
			       < (SELECT needs FROM shoots WHERE id = ?1)`
		)
		.bind(shootId, person, chosen, now.toISOString(), today)
		.run()
		.catch(() => null);
	if (!r || !r.meta.changes) {
		const again = await getShoot(db, shootId);
		return {
			ok: false,
			reason: again?.claims.some((c) => c.person === person) ? 'already' : 'full'
		};
	}
	await audit(db, person, 'shoot.claim', { id: shootId, job: chosen });
	return { ok: true, shoot: (await getShoot(db, shootId))! };
}

export type PutOnOutcome =
	| { ok: true; shoot: Shoot }
	| { ok: false; reason: 'missing' | 'closed' | 'past' | 'person' | 'holds' | 'job' | 'most' };

export const PUT_ON_WORDS: Record<Exclude<PutOnOutcome, { ok: true }>['reason'], string> = {
	missing: 'That shoot is not on the board any more.',
	closed: 'That shoot is closed.',
	past: 'That shoot has already happened.',
	person: 'Pick someone from the Creative team list.',
	holds: 'They already have a spot on this shoot.',
	job: 'Pick photo or video for this shoot.',
	most: 'A shoot takes 12 people at most.'
};

/**
 * A leader puts someone on who has already said yes ("Put them on"). `person` is one of
 * `candidates` (`shootPeople`), keyed as their own claim would be. When every spot is taken the shoot
 * grows by one, in the same batch, so nobody loses theirs. An open ask to them closes. Nobody is
 * told from here: the usual reminders and the day-before email find the spot.
 */
export async function putOnShoot(
	db: D1Database,
	shootId: string,
	person: string,
	job: string | null,
	candidates: readonly string[],
	by: string,
	today: string,
	now = new Date()
): Promise<PutOnOutcome> {
	if (!person || !candidates.includes(person)) return { ok: false, reason: 'person' };
	const s = await getShoot(db, shootId);
	if (!s) return { ok: false, reason: 'missing' };
	if (s.status !== 'open') return { ok: false, reason: 'closed' };
	if (s.date < today) return { ok: false, reason: 'past' };
	if (s.claims.some((c) => c.person === person)) return { ok: false, reason: 'holds' };
	const chosen = s.kind === 'both' ? job : s.kind;
	if (!chosen || !jobsFor(s.kind).includes(chosen as ShootJob)) return { ok: false, reason: 'job' };
	if (s.claims.length >= 12) return { ok: false, reason: 'most' };
	const at = now.toISOString();
	try {
		await db.batch([
			db
				.prepare(`INSERT INTO shoot_claims (shoot_id, person, job, claimed_at) VALUES (?, ?, ?, ?)`)
				.bind(shootId, person, chosen, at),
			db
				.prepare(
					`UPDATE shoots SET updated_at = ?2, needs =
					   (SELECT COUNT(*) FROM shoot_claims WHERE shoot_id = ?1 AND archived_at IS NULL)
					 WHERE id = ?1 AND needs <
					   (SELECT COUNT(*) FROM shoot_claims WHERE shoot_id = ?1 AND archived_at IS NULL)`
				)
				.bind(shootId, at),
			db
				.prepare(
					`UPDATE shoot_asks SET status = 'withdrawn', answered_at = ?
					 WHERE shoot_id = ? AND asked = ? AND status = 'open'`
				)
				.bind(at, shootId, person)
		]);
	} catch {
		// The one-live-claim index: they took a spot themselves a moment ago.
		return { ok: false, reason: 'holds' };
	}
	await audit(db, by, 'shoot.puton', { id: shootId, person, job: chosen });
	return { ok: true, shoot: (await getShoot(db, shootId))! };
}

/**
 * "I can't now": gives the spot back (the claim row is archived, not deleted). `by` is set when a
 * leader takes someone off.
 */
export async function unclaimShoot(
	db: D1Database,
	shootId: string,
	person: string,
	now = new Date(),
	by = person
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE shoot_claims SET archived_at = ?
			 WHERE shoot_id = ? AND person = ? AND archived_at IS NULL AND uploaded_at IS NULL`
		)
		.bind(now.toISOString(), shootId, person)
		.run();
	if (!r.meta.changes) return false;
	// The shots they had ticked go back to the crew: only someone holding a spot can untick, so
	// a tick left behind would block that shot for everyone.
	await db
		.prepare(
			`UPDATE shoot_shot_ticks SET archived_at = ? WHERE shoot_id = ? AND person = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), shootId, person)
		.run();
	await audit(db, by, 'shoot.unclaim', { id: shootId, ...(by === person ? {} : { person }) });
	return true;
}

export type UploadOutcome =
	{ ok: true; shoot: Shoot } | { ok: false; reason: 'no-claim' | 'album' | 'note-long' };

export const UPLOAD_WORDS: Record<Exclude<UploadOutcome, { ok: true }>['reason'], string> = {
	'no-claim': 'You need a spot on this shoot before you can say you have uploaded.',
	album: 'The album link has to start with https:// or http://.',
	'note-long': 'Keep the note under 300 letters.'
};

/**
 * "I've uploaded": stamps the person's claim, with a short note. An album link, if given, is
 * stored on the shoot only while it has none (a coordinator's link is never overwritten).
 */
export async function markUploaded(
	db: D1Database,
	shootId: string,
	person: string,
	note: string,
	albumUrl: string,
	now = new Date()
): Promise<UploadOutcome> {
	const s = await getShoot(db, shootId);
	if (!s || !s.claims.some((c) => c.person === person)) return { ok: false, reason: 'no-claim' };
	const text = note.replace(/\s+/g, ' ').trim();
	if (text.length > 300) return { ok: false, reason: 'note-long' };
	const link = cleanUrl(albumUrl);
	if (link === 'bad') return { ok: false, reason: 'album' };
	const at = now.toISOString();
	await db
		.prepare(
			`UPDATE shoot_claims SET uploaded_at = ?, upload_note = ?
			 WHERE shoot_id = ? AND person = ? AND archived_at IS NULL`
		)
		.bind(at, text, shootId, person)
		.run();
	if (link && !s.albumUrl)
		await db
			.prepare(`UPDATE shoots SET album_url = ?, updated_at = ? WHERE id = ? AND album_url IS NULL`)
			.bind(link, at, shootId)
			.run();
	await audit(db, person, 'shoot.uploaded', { id: shootId });
	return { ok: true, shoot: (await getShoot(db, shootId))! };
}

// ---------- readers for the wire-ups ----------

/**
 * The shoots this person covered and said they uploaded (live claims only), for their own XP.
 * Only ever the person's own rows; never anyone else's claims.
 */
export async function shootsUploaded(
	db: D1Database,
	person: string
): Promise<{ id: string; at: string }[]> {
	if (!person.trim()) return [];
	const { results } = await db
		.prepare(
			`SELECT shoot_id AS id, uploaded_at AS at FROM shoot_claims
			 WHERE person = ? AND archived_at IS NULL AND uploaded_at IS NOT NULL
			 ORDER BY uploaded_at`
		)
		.bind(person)
		.all<{ id: string; at: string }>();
	return results;
}

/** The person's live claims on shoots still to come (calendar feed). */
export async function myUpcomingShoots(
	db: D1Database,
	person: string,
	today: string,
	sinceDays = 0
): Promise<Shoot[]> {
	const from = sinceDays
		? new Date(Date.parse(`${today}T00:00:00Z`) - sinceDays * 86_400_000).toISOString().slice(0, 10)
		: today;
	const all = await listShoots(db);
	return all.filter(
		(s) => s.status !== 'archived' && s.date >= from && s.claims.some((c) => c.person === person)
	);
}
