// "Ask someone" on a shoot (D1: shoot_asks, migration 0211; docs/REFERENCE.md "Shoot board"),
// modelled on the cover ask (requests.ts): a leader (shoots.manage) asks one person on the
// Creative rota to take a spot. The person answers Yes or No from For you or the Shoots page.
// A yes takes the spot ONLY through the shoot board's own guarded `claimShoot`, so a full or
// closed shoot refuses it and nothing is overwritten; a no, or no answer in 48 hours, goes back
// to the leader who asked as a For you item. App-owned: nothing goes to the Sheet, nobody is
// emailed or pushed. Archive, never delete: a closed ask keeps its row. Audit rows hold ids only.
import { audit } from './db.js';
import { besideSweep } from './sweep.js';
import { claimShoot, getShoot } from './shoots.js';
import { jobsFor, spotsLeft, type ShootJob } from '#lib/shoots.js';

/** How long an ask stays open: the cover ask's 48 hours. */
export const ASK_HOURS = 48;

export type AskStatus = 'open' | 'answering' | 'yes' | 'no' | 'expired' | 'taken' | 'withdrawn';

export interface ShootAsk {
	id: string;
	shootId: string;
	asked: string;
	askedBy: string;
	job: ShootJob;
	askedAt: string;
	expiresAt: string;
	status: AskStatus;
	answeredAt: string | null;
}

interface Row {
	id: string;
	shoot_id: string;
	asked: string;
	asked_by: string;
	job: string;
	asked_at: string;
	expires_at: string;
	status: string;
	answered_at: string | null;
}

const toAsk = (r: Row): ShootAsk => ({
	id: r.id,
	shootId: r.shoot_id,
	asked: r.asked,
	askedBy: r.asked_by,
	job: r.job as ShootJob,
	askedAt: r.asked_at,
	expiresAt: r.expires_at,
	status: r.status as AskStatus,
	answeredAt: r.answered_at
});

export type AskOutcome =
	| { ok: true; id: string }
	| {
			ok: false;
			reason: 'missing' | 'closed' | 'past' | 'full' | 'person' | 'holds' | 'asked' | 'job';
	  };

export const ASK_WORDS: Record<Exclude<AskOutcome, { ok: true }>['reason'], string> = {
	missing: 'That shoot is not on the board any more.',
	closed: 'That shoot is closed.',
	past: 'That shoot has already happened.',
	full: 'Every spot on that shoot is taken.',
	person: 'Pick someone from the Creative team list.',
	holds: 'They already have a spot on this shoot.',
	asked: 'They have already been asked about this shoot. Wait for their answer.',
	job: 'Pick photo or video for this shoot.'
};

/** Close asks nobody answered in time: 'expired', so the leader hears and can ask again. */
async function expireAsks(db: D1Database, now: Date): Promise<boolean> {
	// Usually nothing is due: look first, as `sweepSwaps` does, so opening For you does not write (a
	// write empties the request's read cache, and the page then asks again for what it had).
	const due = await db
		.prepare(`SELECT 1 AS d FROM shoot_asks WHERE status = 'open' AND expires_at <= ? LIMIT 1`)
		.bind(now.toISOString())
		.first();
	if (!due) return false;
	await db
		.prepare(
			`UPDATE shoot_asks SET status = 'expired', answered_at = expires_at
			 WHERE status = 'open' AND expires_at <= ?`
		)
		.bind(now.toISOString())
		.run();
	return true;
}

/**
 * A leader asks `person` (a rota name on the Creative rota, from `candidates`) to take a spot.
 * One open ask per person per shoot (a partial unique index, so a second leader at the same
 * moment is refused). `job` is needed only for a "both" shoot.
 */
export async function askForShoot(
	db: D1Database,
	shootId: string,
	person: string,
	job: string | null,
	candidates: readonly string[],
	by: string,
	today: string,
	now = new Date()
): Promise<AskOutcome> {
	const who = person.trim();
	if (!who || !candidates.includes(who)) return { ok: false, reason: 'person' };
	const s = await getShoot(db, shootId);
	if (!s) return { ok: false, reason: 'missing' };
	if (s.status !== 'open') return { ok: false, reason: 'closed' };
	if (s.date < today) return { ok: false, reason: 'past' };
	if (spotsLeft(s) <= 0) return { ok: false, reason: 'full' };
	if (s.claims.some((c) => c.person === who)) return { ok: false, reason: 'holds' };
	const chosen = s.kind === 'both' ? job : s.kind;
	if (!chosen || !jobsFor(s.kind).includes(chosen as ShootJob)) return { ok: false, reason: 'job' };
	await expireAsks(db, now);
	const id = crypto.randomUUID();
	const expires = new Date(now.getTime() + ASK_HOURS * 3600_000).toISOString();
	// The one-open-ask index refuses a second ask (a second leader at the same moment).
	try {
		await db
			.prepare(
				`INSERT INTO shoot_asks (id, shoot_id, asked, asked_by, job, asked_at, expires_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(id, shootId, who, by, chosen, now.toISOString(), expires)
			.run();
	} catch {
		return { ok: false, reason: 'asked' };
	}
	await audit(db, by, 'shoot.ask', { id: shootId, ask: id });
	return { ok: true, id };
}

export type AnswerOutcome =
	{ ok: true; status: 'yes' | 'no' } | { ok: false; reason: 'missing' | 'taken' | 'busy' };

export const ANSWER_WORDS: Record<Exclude<AnswerOutcome, { ok: true }>['reason'], string> = {
	missing: 'That ask has closed. The leader can ask again.',
	taken: 'The spots filled before you answered, so nothing changed. Thank you for saying yes.',
	busy: 'That answer is already going through.'
};

/**
 * The person asked answers. The ask is claimed first (`answering`, so a double tap writes once),
 * then a yes goes through `claimShoot` as the person: a shoot that filled or closed meanwhile
 * closes the ask as `taken`, nothing overwritten. A spot they already hold counts as a yes.
 */
export async function answerShootAsk(
	db: D1Database,
	askId: string,
	person: string,
	yes: boolean,
	today: string,
	now = new Date()
): Promise<AnswerOutcome> {
	await expireAsks(db, now);
	const at = now.toISOString();
	const claim = await db
		.prepare(
			`UPDATE shoot_asks SET status = 'answering' WHERE id = ? AND asked = ? AND status = 'open'`
		)
		.bind(askId, person)
		.run();
	if (!claim.meta.changes) {
		const cur = await db
			.prepare(`SELECT status FROM shoot_asks WHERE id = ? AND asked = ?`)
			.bind(askId, person)
			.first<{ status: string }>();
		return { ok: false, reason: cur?.status === 'answering' ? 'busy' : 'missing' };
	}
	const ask = toAsk(
		(await db.prepare(`SELECT * FROM shoot_asks WHERE id = ?`).bind(askId).first<Row>())!
	);
	const close = (status: AskStatus) =>
		db
			.prepare(
				`UPDATE shoot_asks SET status = ?, answered_at = ? WHERE id = ? AND status = 'answering'`
			)
			.bind(status, at, askId)
			.run();
	if (!yes) {
		await close('no');
		await audit(db, person, 'shoot.ask.answer', { ask: askId, yes: false });
		return { ok: true, status: 'no' };
	}
	const r = await claimShoot(db, ask.shootId, person, ask.job, today, now);
	if (!r.ok && r.reason !== 'already') {
		await close('taken');
		await audit(db, person, 'shoot.ask.answer', { ask: askId, yes: true, taken: true });
		return { ok: false, reason: 'taken' };
	}
	await close('yes');
	await audit(db, person, 'shoot.ask.answer', { ask: askId, yes: true });
	return { ok: true, status: 'yes' };
}

/** The leader takes an open ask back (any leader with shoots.manage). */
export async function withdrawShootAsk(
	db: D1Database,
	askId: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE shoot_asks SET status = 'withdrawn', answered_at = ? WHERE id = ? AND status = 'open'`
		)
		.bind(now.toISOString(), askId)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, 'shoot.ask.withdraw', { ask: askId });
	return true;
}

/** Open asks for this person on shoots still to come and open: the Shoots page and For you. */
export async function openAsksFor(
	db: D1Database,
	person: string,
	today: string,
	now = new Date()
): Promise<(ShootAsk & { title: string; date: string; start: string })[]> {
	if (!person) return [];
	const { results } = await db
		.prepare(
			`SELECT a.*, s.title, s.date, s.start FROM shoot_asks a JOIN shoots s ON s.id = a.shoot_id
			 WHERE a.asked = ? AND a.status = 'open' AND a.expires_at > ?
			   AND s.status = 'open' AND s.date >= ?
			 ORDER BY s.date, s.start`
		)
		.bind(person, now.toISOString(), today)
		.all<Row & { title: string; date: string; start: string }>();
	return results.map((r) => ({ ...toAsk(r), title: r.title, date: r.date, start: r.start }));
}

/** Every ask on these shoots that a leader should see: open ones and the latest closed one per
 *  person. One query for all of them (never one per shoot). */
export async function asksForShoots(
	db: D1Database,
	shootIds: readonly string[],
	now = new Date()
): Promise<Map<string, ShootAsk[]>> {
	const out = new Map<string, ShootAsk[]>();
	if (!shootIds.length) return out;
	await expireAsks(db, now);
	const marks = shootIds.map(() => '?').join(',');
	const { results } = await db
		.prepare(
			`SELECT * FROM shoot_asks WHERE shoot_id IN (${marks}) AND status != 'withdrawn'
			 ORDER BY asked_at DESC`
		)
		.bind(...shootIds)
		.all<Row>();
	const seen = new Set<string>();
	for (const r of results) {
		const k = `${r.shoot_id}|${r.asked}`;
		if (seen.has(k)) continue;
		seen.add(k);
		out.set(r.shoot_id, [...(out.get(r.shoot_id) ?? []), toAsk(r)]);
	}
	return out;
}

/** Answers to asks this leader made, since `since`: For you items for the leader who asked. */
export async function askAnswersFor(
	db: D1Database,
	askedBy: string,
	since: string,
	now = new Date()
): Promise<(ShootAsk & { title: string })[]> {
	if (!askedBy) return [];
	const { results } = await besideSweep(
		() => expireAsks(db, now),
		() =>
			db
				.prepare(
					`SELECT a.*, s.title FROM shoot_asks a JOIN shoots s ON s.id = a.shoot_id
					 WHERE a.asked_by = ? AND a.status IN ('yes', 'no', 'expired', 'taken')
					   AND a.answered_at >= ?
					 ORDER BY a.answered_at DESC LIMIT 20`
				)
				.bind(askedBy, since)
				.all<Row & { title: string }>()
	);
	return results.map((r) => ({ ...toAsk(r), title: r.title }));
}

/** The words a leader reads about one ask, first name only. */
export function askWords(a: Pick<ShootAsk, 'asked' | 'status'>): string {
	const who = a.asked.split(/\s+/)[0] ?? a.asked;
	switch (a.status) {
		case 'open':
		case 'answering':
			return `Asked ${who}, waiting`;
		case 'yes':
			return `${who} said yes`;
		case 'no':
			return `${who} said no`;
		case 'expired':
			return `${who} did not answer`;
		case 'taken':
			return `${who} said yes, but it was full`;
		default:
			return '';
	}
}
