// Gear upkeep and the wishlist (D1, migration 0155). App-owned: nothing goes to the Sheet and
// nobody is emailed. Routes check `gear.read` (everything the team does) or `gear.manage`
// (changing the schedule, a wish's status, archiving) and pass the rota name as `by`. Archive,
// never delete; every change is audited with ids only (never a note or a name of a wish).
import { can, type AnyRole } from '#lib/capabilities.js';
import {
	cleanUpkeepInput,
	cleanWishInput,
	dueNow,
	rollDate,
	upkeepState,
	UPKEEP_LIMITS,
	WISH_LIMITS,
	WISH_STATUSES,
	type UpkeepInput,
	type UpkeepJob,
	type UpkeepProblems,
	type UpkeepUnit,
	type Wish,
	type WishInput,
	type WishPriority,
	type WishProblems,
	type WishStatus
} from '#lib/gear-upkeep.js';
import { audit, todayIso } from './db.js';
import { wishLine } from './chat-lines.js';

const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 8);
const firstName = (rota: string) => rota.trim().split(/\s+/)[0] ?? '';

interface UpkeepRow {
	id: string;
	gear_id: string;
	gear_name: string | null;
	room: string;
	what: string;
	every_n: number;
	every_unit: string;
	role: string;
	howto: string;
	guide: string;
	last_done: string | null;
	last_done_by: string;
	next_due: string;
	gear_room: string | null;
}

const toJob = (r: UpkeepRow): UpkeepJob => ({
	id: r.id,
	gearId: r.gear_id,
	gearName: r.gear_name ?? '',
	room: r.gear_id ? (r.gear_room ?? '') : r.room,
	what: r.what,
	everyN: r.every_n,
	everyUnit: r.every_unit as UpkeepUnit,
	role: r.role,
	howto: r.howto,
	guide: r.guide,
	lastDone: r.last_done,
	// First name only: the team page never shows a full name.
	lastDoneBy: firstName(r.last_done_by),
	nextDue: r.next_due
});

/** Live jobs, soonest due first. A job on an archived item is left out. */
export async function listUpkeep(db: D1Database): Promise<UpkeepJob[]> {
	const { results } = await db
		.prepare(
			`SELECT u.id, u.gear_id, g.name AS gear_name, u.room, g.room AS gear_room, u.what, u.every_n,
			        u.every_unit, u.role, u.howto, u.guide, u.last_done, u.last_done_by, u.next_due
			 FROM gear_upkeep u LEFT JOIN gear g ON g.id = u.gear_id
			 WHERE u.archived_at IS NULL AND (u.gear_id = '' OR g.archived_at IS NULL)
			 ORDER BY u.next_due, u.what COLLATE NOCASE, u.id`
		)
		.all<UpkeepRow>();
	return results.map(toJob);
}

/** Jobs due today or past (never throws: the quiet items must not break a page). */
export async function dueUpkeep(db: D1Database, today = todayIso()): Promise<UpkeepJob[]> {
	try {
		return dueNow(await listUpkeep(db), today);
	} catch {
		return [];
	}
}

/** The "Needs you" row's input: gear.manage only, jobs due today or past. Never throws. */
export async function upkeepForQueue(
	db: D1Database,
	roles: readonly AnyRole[],
	today: string
): Promise<{ what: string; where: string; overdue: boolean }[]> {
	if (!can(roles, 'gear.manage')) return [];
	return (await dueUpkeep(db, today)).map((j) => ({
		what: j.what,
		where: j.gearName || j.room || 'the whole room',
		overdue: upkeepState(j.nextDue, today) === 'overdue'
	}));
}

export type UpkeepWrite =
	{ ok: true; id: string } | { ok: false; problems: UpkeepProblems } | { ok: false; missing: true };

async function gearLive(db: D1Database, id: string): Promise<boolean> {
	if (!id) return true;
	return !!(await db
		.prepare(`SELECT 1 AS ok FROM gear WHERE id = ? AND archived_at IS NULL`)
		.bind(id)
		.first());
}

export async function createUpkeep(
	db: D1Database,
	by: string,
	input: UpkeepInput,
	now = new Date()
): Promise<UpkeepWrite> {
	const today = todayIso(now);
	const c = cleanUpkeepInput(input, today);
	if (!c.ok) return c;
	if (!(await gearLive(db, c.value.gearId)))
		return { ok: false, problems: { where: 'That item is not on the list any more.' } };
	const v = c.value;
	const id = newId();
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO gear_upkeep (id, gear_id, room, what, every_n, every_unit, role, howto, guide,
			   next_due, created_by, created_at, updated_by, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			v.gearId,
			v.room,
			v.what,
			v.everyN,
			v.everyUnit,
			v.role,
			v.howto,
			v.guide,
			v.firstDue,
			by,
			at,
			by,
			at
		)
		.run();
	await audit(db, by, 'gear.upkeep.create', { id });
	return { ok: true, id };
}

export async function updateUpkeep(
	db: D1Database,
	by: string,
	id: string,
	input: UpkeepInput,
	now = new Date()
): Promise<UpkeepWrite> {
	const c = cleanUpkeepInput(input, todayIso(now));
	if (!c.ok) return c;
	if (!(await gearLive(db, c.value.gearId)))
		return { ok: false, problems: { where: 'That item is not on the list any more.' } };
	const v = c.value;
	const row = await db
		.prepare(`SELECT last_done FROM gear_upkeep WHERE id = ? AND archived_at IS NULL`)
		.bind(id)
		.first<{ last_done: string | null }>();
	if (!row) return { ok: false, missing: true };
	// A change of gap re-rolls from the last time it was done; a job never done keeps the date
	// the leader typed.
	const next = row.last_done ? rollDate(row.last_done, v.everyN, v.everyUnit) : v.firstDue;
	await db
		.prepare(
			`UPDATE gear_upkeep SET gear_id = ?, room = ?, what = ?, every_n = ?, every_unit = ?, role = ?,
			   howto = ?, guide = ?, next_due = ?, updated_by = ?, updated_at = ?
			 WHERE id = ? AND archived_at IS NULL`
		)
		.bind(
			v.gearId,
			v.room,
			v.what,
			v.everyN,
			v.everyUnit,
			v.role,
			v.howto,
			v.guide,
			next,
			by,
			now.toISOString(),
			id
		)
		.run();
	await audit(db, by, 'gear.upkeep.update', { id });
	return { ok: true, id };
}

export async function archiveUpkeep(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.prepare(
			`UPDATE gear_upkeep SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ?
			 WHERE id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), by, now.toISOString(), by, id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, 'gear.upkeep.archive', { id });
	return true;
}

export type DoneResult =
	{ ok: true; nextDue: string } | { ok: false; reason: 'missing' | 'already' };

/**
 * Mark a job done today and roll its next date. `expected` is the due date the person saw: a
 * second tap (or another person's) that arrives after the roll finds a different date and
 * changes nothing, so the schedule never jumps twice for one visit.
 */
export async function markUpkeepDone(
	db: D1Database,
	by: string,
	id: string,
	expected: string,
	note: string,
	now = new Date()
): Promise<DoneResult> {
	const today = todayIso(now);
	const row = await db
		.prepare(
			`SELECT every_n, every_unit, next_due FROM gear_upkeep WHERE id = ? AND archived_at IS NULL`
		)
		.bind(id)
		.first<{ every_n: number; every_unit: string; next_due: string }>();
	if (!row) return { ok: false, reason: 'missing' };
	if (row.next_due !== expected) return { ok: false, reason: 'already' };
	const next = rollDate(today, row.every_n, row.every_unit as UpkeepUnit);
	const claimed = await db
		.prepare(
			`UPDATE gear_upkeep SET last_done = ?, last_done_by = ?, next_due = ?, updated_at = ?, updated_by = ?
			 WHERE id = ? AND archived_at IS NULL AND next_due = ?`
		)
		.bind(today, by, next, now.toISOString(), by, id, expected)
		.run();
	if (!claimed.meta?.changes) return { ok: false, reason: 'already' };
	await db
		.prepare(
			`INSERT INTO gear_upkeep_done (upkeep_id, done_on, person, note, created_at) VALUES (?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			today,
			by,
			note.replace(/\s+/g, ' ').trim().slice(0, UPKEEP_LIMITS.note),
			now.toISOString()
		)
		.run();
	await audit(db, by, 'gear.upkeep.done', { id });
	return { ok: true, nextDue: next };
}

/** The last few times a job was done (first names, a date and any note), newest first. */
export async function upkeepLog(
	db: D1Database,
	id: string,
	limit = 5
): Promise<{ doneOn: string; by: string; note: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT done_on, person, note FROM gear_upkeep_done WHERE upkeep_id = ? ORDER BY id DESC LIMIT ?`
		)
		.bind(id, limit)
		.all<{ done_on: string; person: string; note: string }>();
	return results.map((r) => ({ doneOn: r.done_on, by: firstName(r.person), note: r.note }));
}

/**
 * `upkeepLog` for many jobs in ONE query (the upkeep page lists every job: a read per job was a
 * round trip per job). The same rows per job, newest first; a job with no log is absent.
 */
export async function upkeepLogs(
	db: D1Database,
	ids: readonly string[],
	limit = 5
): Promise<Map<string, { doneOn: string; by: string; note: string }[]>> {
	const out = new Map<string, { doneOn: string; by: string; note: string }[]>();
	if (!ids.length) return out;
	const { results } = await db
		.prepare(
			`SELECT upkeep_id, done_on, person, note FROM (
				 SELECT id, upkeep_id, done_on, person, note,
				        ROW_NUMBER() OVER (PARTITION BY upkeep_id ORDER BY id DESC) AS n
				 FROM gear_upkeep_done
				 WHERE upkeep_id IN (SELECT value FROM json_each(?1))
			 ) WHERE n <= ?2 ORDER BY upkeep_id, id DESC`
		)
		.bind(JSON.stringify([...new Set(ids)]), limit)
		.all<{ upkeep_id: string; done_on: string; person: string; note: string }>();
	for (const r of results) {
		const list = out.get(r.upkeep_id) ?? [];
		list.push({ doneOn: r.done_on, by: firstName(r.person), note: r.note });
		out.set(r.upkeep_id, list);
	}
	return out;
}

// ---- Wishlist ------------------------------------------------------------------------------

interface WishRow {
	id: string;
	name: string;
	why: string;
	priority: string;
	link: string;
	status: string;
	created_by: string;
	created_at: string;
	votes: number;
	mine: number;
}

/** Live wishes with vote counts and the reader's own vote. Never who else voted. */
export async function listWishes(db: D1Database, person: string): Promise<Wish[]> {
	const { results } = await db
		.prepare(
			`SELECT w.id, w.name, w.why, w.priority, w.link, w.status, w.created_by, w.created_at,
			   (SELECT COUNT(*) FROM gear_wish_votes v WHERE v.wish_id = w.id AND v.withdrawn_at IS NULL) AS votes,
			   (SELECT COUNT(*) FROM gear_wish_votes v WHERE v.wish_id = w.id AND v.person = ? AND v.withdrawn_at IS NULL) AS mine
			 FROM gear_wishes w WHERE w.archived_at IS NULL`
		)
		.bind(person)
		.all<WishRow>();
	return results.map((r) => ({
		id: r.id,
		name: r.name,
		why: r.why,
		priority: r.priority as WishPriority,
		link: r.link,
		status: r.status as WishStatus,
		votes: r.votes,
		mine: r.mine > 0,
		from: firstName(r.created_by),
		createdAt: r.created_at
	}));
}

export type WishWrite =
	{ ok: true; id: string } | { ok: false; problems: WishProblems } | { ok: false; limited: true };

export async function addWish(
	db: D1Database,
	by: string,
	input: WishInput,
	now = new Date()
): Promise<WishWrite> {
	const c = cleanWishInput(input);
	if (!c.ok) return c;
	const since = new Date(now.getTime() - 86_400_000).toISOString();
	const n = await db
		.prepare(`SELECT COUNT(*) AS n FROM gear_wishes WHERE created_by = ? AND created_at > ?`)
		.bind(by, since)
		.first<{ n: number }>();
	if ((n?.n ?? 0) >= WISH_LIMITS.perDay) return { ok: false, limited: true };
	const v = c.value;
	const id = newId();
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO gear_wishes (id, name, why, priority, link, created_by, created_at, updated_by, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, v.name, v.why, v.priority, v.link, by, at, by, at)
		.run();
	await audit(db, by, 'gear.wish.add', { id });
	await wishLine(db, { id, name: v.name }, now);
	return { ok: true, id };
}

export async function setWishStatus(
	db: D1Database,
	by: string,
	id: string,
	status: string,
	now = new Date()
): Promise<boolean> {
	if (!WISH_STATUSES.includes(status as WishStatus)) return false;
	const done = await db
		.prepare(
			`UPDATE gear_wishes SET status = ?, updated_at = ?, updated_by = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(status, now.toISOString(), by, id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, 'gear.wish.status', { id, status });
	return true;
}

export async function archiveWish(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.prepare(
			`UPDATE gear_wishes SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ?
			 WHERE id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), by, now.toISOString(), by, id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, 'gear.wish.archive', { id });
	return true;
}

/** One vote each, only your own: `person` is always `locals.rota`. Returns false for a missing wish. */
export async function setWishVote(
	db: D1Database,
	person: string,
	id: string,
	on: boolean,
	now = new Date()
): Promise<boolean> {
	const live = await db
		.prepare(`SELECT 1 AS ok FROM gear_wishes WHERE id = ? AND archived_at IS NULL`)
		.bind(id)
		.first();
	if (!live) return false;
	const at = now.toISOString();
	if (on) {
		await db
			.prepare(
				`INSERT INTO gear_wish_votes (wish_id, person, created_at) VALUES (?, ?, ?)
				 ON CONFLICT (wish_id, person) DO UPDATE SET withdrawn_at = NULL`
			)
			.bind(id, person, at)
			.run();
	} else {
		await db
			.prepare(
				`UPDATE gear_wish_votes SET withdrawn_at = ? WHERE wish_id = ? AND person = ? AND withdrawn_at IS NULL`
			)
			.bind(at, id, person)
			.run();
	}
	await audit(db, person, on ? 'gear.wish.vote' : 'gear.wish.unvote', { id });
	return true;
}
