// Coordinator thanks (docs/REFERENCE.md "Thanks", table `thanks`). Routes check `thanks.give` or
// `thanks.receive`; the giver and the receiver are always from locals or the Roster, never a
// free name. Private to the receiver and coordinators. Archive, never delete; audited. Nothing
// is emailed, nothing goes to the Sheet. A minor's thanks are the same as anyone's.
import { isSlot } from '#lib/part-words.js';
import {
	cleanNote,
	isThanksReason,
	THANKS_PER_DAY,
	type Thanks,
	type ThanksReason
} from '#lib/thanks.js';
import { audit, listPeople, servicesInRange, todayIso } from './db.js';

interface Row {
	id: string;
	to_person: string;
	from_person: string;
	reason: string;
	note: string;
	service_date: string;
	created_at: string;
	seen_at: string | null;
}

const toThanks = (r: Row): Thanks => ({
	id: r.id,
	to: r.to_person,
	from: r.from_person,
	reason: (isThanksReason(r.reason) ? r.reason : 'great') as ThanksReason,
	note: r.note,
	sunday: r.service_date,
	createdAt: r.created_at,
	seenAt: r.seen_at
});

const SELECT = `SELECT id, to_person, from_person, reason, note, service_date, created_at, seen_at
	FROM thanks`;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Everyone who held a job on that day, special services included. Rota names. */
export async function sundayTeam(db: D1Database, date: string): Promise<string[]> {
	if (!DAY.test(date)) return [];
	const [rows, people] = await Promise.all([servicesInRange(db, date, `${date}~`), listPeople(db)]);
	const roster = new Set(people.map((p) => p.rota));
	const names = new Set<string>();
	for (const row of rows)
		for (const [slot, name] of Object.entries(row.slots))
			if (isSlot(slot) && typeof name === 'string' && roster.has(name)) names.add(name);
	return [...names].sort((a, b) => a.localeCompare(b));
}

export type GiveResult =
	{ ok: true; sent: number; message: string } | { ok: false; status: number; message: string };

export interface GiveInput {
	by: string;
	/** Rota names. */
	to: readonly string[];
	reason: unknown;
	note?: unknown;
	/** yyyy-MM-dd or ''. */
	sunday?: string;
}

export async function giveThanks(
	db: D1Database,
	v: GiveInput,
	now = new Date()
): Promise<GiveResult> {
	const by = v.by.trim();
	if (!by) return { ok: false, status: 400, message: 'Sign in again to send thanks.' };
	if (!isThanksReason(v.reason))
		return { ok: false, status: 400, message: 'Choose what the thanks is for.' };
	const today = todayIso(now);
	const sunday = v.sunday ?? '';
	if (sunday && (!DAY.test(sunday) || sunday > today))
		return { ok: false, status: 400, message: 'That Sunday has not happened yet.' };
	const roster = new Set((await listPeople(db)).map((p) => p.rota));
	const to = [...new Set(v.to)].filter((n) => roster.has(n) && n !== by);
	if (!to.length)
		return {
			ok: false,
			status: 400,
			message: v.to.includes(by)
				? 'Thanks go to other people, not to yourself.'
				: 'Nobody on the Roster to send it to.'
		};
	// Archived ones still count, so archiving never frees the day's limit.
	const used = await db
		.prepare(`SELECT COUNT(*) AS n FROM thanks WHERE from_person = ? AND given_on = ?`)
		.bind(by, today)
		.first<{ n: number }>();
	if ((used?.n ?? 0) + to.length > THANKS_PER_DAY)
		return {
			ok: false,
			status: 429,
			message: `That is past ${THANKS_PER_DAY} thanks in one day. Try again tomorrow.`
		};
	const note = cleanNote(v.note);
	const at = now.toISOString();
	// One batch (one transaction), each row guarded by the day's count, so two sends at once
	// can never go past the limit between the check above and the writes.
	const rows = await db.batch(
		to.map((name) =>
			db
				.prepare(
					`INSERT OR IGNORE INTO thanks
					 (id, to_person, from_person, reason, note, service_date, given_on, created_at)
					 SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
					 WHERE (SELECT COUNT(*) FROM thanks WHERE from_person = ?3 AND given_on = ?7) < ?9`
				)
				.bind(crypto.randomUUID(), name, by, v.reason, note, sunday, today, at, THANKS_PER_DAY)
		)
	);
	const sent = rows.filter((r) => r.meta?.changes).length;
	if (!sent) {
		const usedNow = await db
			.prepare(`SELECT COUNT(*) AS n FROM thanks WHERE from_person = ? AND given_on = ?`)
			.bind(by, today)
			.first<{ n: number }>();
		return (usedNow?.n ?? 0) >= THANKS_PER_DAY
			? {
					ok: false,
					status: 429,
					message: `That is past ${THANKS_PER_DAY} thanks in one day. Try again tomorrow.`
				}
			: { ok: false, status: 409, message: 'You already sent that thanks today.' };
	}
	await audit(db, by, 'thanks.give', { to, reason: v.reason, sunday });
	return {
		ok: true,
		sent,
		message: sent === 1 ? `Thanks sent to ${to[0]}.` : `Thanks sent to ${sent} people.`
	};
}

/** One person's thanks, newest first. Only ever call with the viewer's own name, or for a coordinator. */
export async function thanksFor(db: D1Database, person: string, limit = 100): Promise<Thanks[]> {
	if (!person) return [];
	const { results } = await db
		.prepare(
			`${SELECT} WHERE to_person = ? AND archived_at IS NULL ORDER BY created_at DESC, id LIMIT ?`
		)
		.bind(person, limit)
		.all<Row>();
	return results.map(toThanks);
}

/** Thanks about one Sunday (coordinators: the recap). */
export async function thanksOn(db: D1Database, date: string): Promise<Thanks[]> {
	const { results } = await db
		.prepare(`${SELECT} WHERE service_date = ? AND archived_at IS NULL ORDER BY to_person`)
		.bind(date)
		.all<Row>();
	return results.map(toThanks);
}

export async function archiveThanks(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE thanks SET archived_at = ?, archived_by = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), by, id)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, 'thanks.archive', { id });
	return true;
}

/** The receiver's gentle moment is shown once: marks their own unseen thanks as seen. */
export async function markThanksSeen(
	db: D1Database,
	person: string,
	now = new Date()
): Promise<void> {
	if (!person) return;
	await db
		.prepare(`UPDATE thanks SET seen_at = ? WHERE to_person = ? AND seen_at IS NULL`)
		.bind(now.toISOString(), person)
		.run();
}
