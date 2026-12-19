// The store of asks for a band place or a choir Sunday (docs/REFERENCE.md "Asking the person
// suggested", migration 0250). Only this file writes `worship_asks`; who may be asked, the message and
// what a yes does are in suggested-asks.ts.
import { audit } from './db.js';
import { REQUEST_HOURS } from './requests.js';

export type WorshipKind = 'band' | 'choir';

export interface WorshipAskRow {
	id: string;
	kind: WorshipKind;
	/** The band service's key, or the choir's date. */
	ref: string;
	date: string;
	position_id: string;
	suggested_by: string;
	asked: string;
	asked_at: string;
	expires_at: string;
	status: string;
	answered_at: string | null;
	outcome: string;
}

/** A yes stuck mid-write longer than this opens again (the Worker died mid-call). */
const CLAIM_MS = 2 * 60_000;

export async function expireWorshipAsks(db: D1Database, now: Date): Promise<void> {
	const iso = now.toISOString();
	const stuck = new Date(now.getTime() - CLAIM_MS).toISOString();
	const due = await db
		.prepare(
			`SELECT 1 AS d FROM worship_asks WHERE (status = 'open' AND expires_at <= ?1)
			   OR (status = 'answering' AND answered_at <= ?2) LIMIT 1`
		)
		.bind(iso, stuck)
		.first();
	if (!due) return;
	await db.batch([
		db
			.prepare(
				`UPDATE worship_asks SET status = 'open', answered_at = NULL
				 WHERE status = 'answering' AND answered_at <= ?`
			)
			.bind(stuck),
		db
			.prepare(
				`UPDATE worship_asks SET status = 'expired', answered_at = ?1, outcome = 'No answer in time'
				 WHERE status = 'open' AND expires_at <= ?1`
			)
			.bind(iso)
	]);
}

/** One ask, once ever for this person and place: false when they have been asked already. */
export async function addWorshipAsk(
	db: D1Database,
	i: Pick<WorshipAskRow, 'kind' | 'ref' | 'date' | 'position_id' | 'suggested_by' | 'asked'>,
	now: Date
): Promise<boolean> {
	const id = crypto.randomUUID();
	const r = await db
		.prepare(
			`INSERT INTO worship_asks
			   (id, kind, ref, date, position_id, suggested_by, asked, asked_at, expires_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`
		)
		.bind(
			id,
			i.kind,
			i.ref,
			i.date,
			i.position_id,
			i.suggested_by,
			i.asked,
			now.toISOString(),
			new Date(now.getTime() + REQUEST_HOURS * 3_600_000).toISOString()
		)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, i.suggested_by, 'worship-ask', { id });
	return true;
}

export const worshipAsk = (db: D1Database, id: string) =>
	db.prepare(`SELECT * FROM worship_asks WHERE id = ?`).bind(id).first<WorshipAskRow>();

export async function openWorshipAsks(
	db: D1Database,
	kind: WorshipKind,
	today: string
): Promise<WorshipAskRow[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM worship_asks WHERE kind = ? AND status = 'open' AND date >= ? ORDER BY asked_at`
		)
		.bind(kind, today)
		.all<WorshipAskRow>();
	return results ?? [];
}

export async function wasAsked(
	db: D1Database,
	i: Pick<WorshipAskRow, 'kind' | 'ref' | 'position_id' | 'asked'>
): Promise<boolean> {
	return !!(await db
		.prepare(
			`SELECT 1 AS x FROM worship_asks WHERE kind = ? AND ref = ? AND position_id = ? AND asked = ?`
		)
		.bind(i.kind, i.ref, i.position_id, i.asked)
		.first());
}

/** Move an ask from one state to another. False when it was not in `from` any more. */
export async function moveWorshipAsk(
	db: D1Database,
	id: string,
	from: 'open' | 'answering',
	to: string,
	outcome: string,
	now: Date
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE worship_asks SET status = ?1, outcome = ?2,
			   answered_at = CASE WHEN ?1 = 'open' THEN NULL ELSE ?3 END
			 WHERE id = ?4 AND status = ?5`
		)
		.bind(to, outcome, now.toISOString(), id, from)
		.run();
	return !!r.meta.changes;
}

/** The person is back: their open asks for that place close. Returns who had been asked. */
export async function withdrawWorshipAsks(
	db: D1Database,
	kind: WorshipKind,
	ref: string,
	person: string,
	now = new Date()
): Promise<string[]> {
	const { results } = await db
		.prepare(
			`SELECT id, asked FROM worship_asks
			 WHERE kind = ? AND ref = ? AND suggested_by = ? AND status = 'open'`
		)
		.bind(kind, ref, person)
		.all<{ id: string; asked: string }>();
	const out: string[] = [];
	for (const r of results ?? [])
		if (await moveWorshipAsk(db, r.id, 'open', 'withdrawn', 'Not needed any more', now))
			out.push(r.asked);
	return out;
}

/** Everyone a person's suggestion has reached for one place. */
export async function askedFor(
	db: D1Database,
	kind: WorshipKind,
	ref: string,
	person: string
): Promise<string[]> {
	const { results } = await db
		.prepare(
			`SELECT asked FROM worship_asks WHERE kind = ? AND ref = ? AND suggested_by = ?
			   AND status IN ('open', 'answering') ORDER BY asked_at`
		)
		.bind(kind, ref, person)
		.all<{ asked: string }>();
	return (results ?? []).map((r) => r.asked);
}

const STATE_WORDS: Record<string, string> = {
	open: 'asked, no answer yet',
	answering: 'asked, no answer yet',
	yes: 'said yes',
	no: 'said no',
	expired: 'asked, did not answer'
};

/**
 * Where the suggestion stands, for the worship leaders: by `ref|position|person asked`. A place with
 * no ask is "not asked", and never says why.
 */
export async function worshipAskWords(
	db: D1Database,
	kind: WorshipKind,
	refs: readonly string[]
): Promise<(ref: string, position: string, asked: string) => string> {
	const { results } = await db
		.prepare(
			`SELECT ref, position_id, asked, status FROM worship_asks
			 WHERE kind = ? AND ref IN (SELECT value FROM json_each(?))`
		)
		.bind(kind, JSON.stringify(refs))
		.all<Pick<WorshipAskRow, 'ref' | 'position_id' | 'asked' | 'status'>>();
	const key = (ref: string, position: string, asked: string) =>
		`${ref}|${position}|${asked.trim().toLowerCase()}`;
	const by = new Map(
		(results ?? []).map((r) => [key(r.ref, r.position_id, r.asked), STATE_WORDS[r.status]])
	);
	return (ref, position, asked) => by.get(key(ref, position, asked)) ?? 'not asked';
}
