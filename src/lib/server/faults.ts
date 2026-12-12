// Faults (D1 `faults`, migration 0040). App-owned and quiet: this is NOT the Sheet's
// reportProblem form, nothing is written to the Sheet and nobody is emailed (docs/SWITCH.md).
// Routes check `faults.report` / `faults.manage`; the person is always `locals.rota`.
// Archive, never delete.
import {
	cleanFaultInput,
	FAULT_STATES,
	type Fault,
	type FaultInput,
	type FaultProblems,
	type FaultService,
	type FaultState
} from '#lib/faults.js';
import { audit } from './db.js';
import { faultLine } from './chat-lines.js';

/** One person's limits. Plenty for a bad morning, not for a stuck button or a prank. */
export const FAULT_LIMITS = { perHour: 12, perDay: 30, repeatSeconds: 60 };

interface FaultRow {
	id: string;
	gear_id: string | null;
	gear_name: string | null;
	room: string | null;
	card: string;
	step: number | null;
	what: string;
	happened_at: string;
	service: string;
	special: string;
	stopping: number;
	person: string;
	state: string;
	created_at: string;
	updated_at: string;
	updated_by: string;
	archived_at: string | null;
}

const toFault = (r: FaultRow): Fault => ({
	id: r.id,
	gearId: r.gear_id,
	gearName: r.gear_name,
	room: r.room ?? '',
	card: r.card,
	step: r.step,
	what: r.what,
	happenedAt: r.happened_at,
	service: r.service as FaultService,
	special: r.special ?? '',
	stopping: r.stopping === 1,
	person: r.person,
	state: r.state as FaultState,
	createdAt: r.created_at,
	updatedAt: r.updated_at,
	updatedBy: r.updated_by,
	archivedAt: r.archived_at
});

const SELECT = `SELECT f.*, g.name AS gear_name, g.room AS room FROM faults f
	LEFT JOIN gear g ON g.id = f.gear_id`;

export type ReportResult =
	| { ok: true; id: string; repeated: boolean }
	| { ok: false; reason: 'invalid'; problems: FaultProblems }
	| { ok: false; reason: 'limited' };

/**
 * Stores one report. `fixed` is a help card's "This fixed it": kept for the counts, but never
 * waiting on anyone. A second tap with the same words within a minute is the same report.
 */
export async function reportFault(
	db: D1Database,
	person: string,
	input: FaultInput,
	opts: { fixed?: boolean; now?: Date } = {}
): Promise<ReportResult> {
	const now = opts.now ?? new Date();
	const r = cleanFaultInput(input, now);
	if (!r.ok) return { ok: false, reason: 'invalid', problems: r.problems };
	const v = r.value;
	// An item that is not there (or retired) is dropped rather than refused: keep the report.
	const gearId = v.gearId
		? ((
				await db
					.prepare(`SELECT id FROM gear WHERE id = ? AND archived_at IS NULL`)
					.bind(v.gearId)
					.first<{ id: string }>()
			)?.id ?? null)
		: null;
	const since = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();
	const same = await db
		.prepare(
			`SELECT id FROM faults WHERE person = ? AND what = ? AND IFNULL(gear_id, '') = ? AND created_at > ?`
		)
		.bind(person, v.what, gearId ?? '', since(FAULT_LIMITS.repeatSeconds))
		.first<{ id: string }>();
	if (same) return { ok: true, id: same.id, repeated: true };

	const id = crypto.randomUUID();
	const at = now.toISOString();
	// The limits and the insert are one statement, so a burst cannot slip past them.
	const done = await db
		.prepare(
			`INSERT INTO faults (id, gear_id, card, step, what, happened_at, service, stopping, person,
			 state, created_at, updated_at, updated_by, special)
			 SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11, ?9, ?16
			 WHERE (SELECT COUNT(*) FROM faults WHERE person = ?9 AND created_at > ?12) < ?13
			   AND (SELECT COUNT(*) FROM faults WHERE person = ?9 AND created_at > ?14) < ?15`
		)
		.bind(
			id,
			gearId,
			v.card,
			v.step,
			v.what,
			v.happenedAt,
			v.service,
			v.stopping ? 1 : 0,
			person,
			opts.fixed ? 'fixed' : 'new',
			at,
			since(3600),
			FAULT_LIMITS.perHour,
			since(86400),
			FAULT_LIMITS.perDay,
			v.special
		)
		.run();
	if (!done.meta?.changes) return { ok: false, reason: 'limited' };
	await audit(db, person, 'fault.report', { id, gear: gearId, card: v.card, stopping: v.stopping });
	if (!opts.fixed) {
		const g = gearId
			? await db
					.prepare(`SELECT name FROM gear WHERE id = ?`)
					.bind(gearId)
					.first<{ name: string }>()
					.catch(() => null)
			: null;
		await faultLine(db, { id, gearName: g?.name ?? null, stopping: !!v.stopping }, now);
	}
	return { ok: true, id, repeated: false };
}

/** Every fault, newest first (the archive only when asked). For coordinators. */
export async function listFaults(
	db: D1Database,
	opts: { archived?: boolean } = {}
): Promise<Fault[]> {
	const { results } = await db
		.prepare(
			`${SELECT} WHERE f.archived_at IS ${opts.archived ? 'NOT NULL' : 'NULL'}
			 ORDER BY f.created_at DESC, f.id LIMIT 500`
		)
		.all<FaultRow>();
	return results.map(toFault);
}

/** What a gear page shows everyone: faults not yet fixed, without who reported them. */
export async function openFaultsFor(
	db: D1Database,
	gearId: string
): Promise<
	{ id: string; what: string; happenedAt: string; state: FaultState; stopping: boolean }[]
> {
	const { results } = await db
		.prepare(
			`${SELECT} WHERE f.gear_id = ? AND f.state != 'fixed' AND f.archived_at IS NULL
			 ORDER BY f.created_at DESC LIMIT 20`
		)
		.bind(gearId)
		.all<FaultRow>();
	return results.map(toFault).map((f) => ({
		id: f.id,
		what: f.what,
		happenedAt: f.happenedAt,
		state: f.state,
		stopping: f.stopping
	}));
}

/** Open faults per item, for the gear grid. */
export async function openFaultCounts(db: D1Database): Promise<Record<string, number>> {
	const { results } = await db
		.prepare(
			`SELECT gear_id AS id, COUNT(*) AS n FROM faults
			 WHERE gear_id IS NOT NULL AND state != 'fixed' AND archived_at IS NULL GROUP BY gear_id`
		)
		.all<{ id: string; n: number }>();
	return Object.fromEntries(results.map((r) => [r.id, r.n]));
}

/** New faults that are stopping someone: the "Needs you" row. */
export async function stoppingFaults(
	db: D1Database
): Promise<{ id: string; title: string; what: string; from: string; at: string }[]> {
	const { results } = await db
		.prepare(
			`${SELECT} WHERE f.state = 'new' AND f.stopping = 1 AND f.archived_at IS NULL
			 ORDER BY f.created_at DESC LIMIT 20`
		)
		.all<FaultRow>();
	return results.map((r) => ({
		id: r.id,
		title: r.gear_name ?? '',
		what: r.what,
		// The reporter's first name only.
		from: (r.person ?? '').trim().split(/\s+/)[0] ?? '',
		at: r.created_at
	}));
}

export async function setFaultState(
	db: D1Database,
	by: string,
	id: string,
	state: string,
	now = new Date()
): Promise<boolean> {
	if (!FAULT_STATES.includes(state as FaultState)) return false;
	const done = await db
		.prepare(
			`UPDATE faults SET state = ?, updated_at = ?, updated_by = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(state, now.toISOString(), by, id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, 'fault.state', { id, state });
	return true;
}

export async function setFaultArchived(
	db: D1Database,
	by: string,
	id: string,
	archived: boolean,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.prepare(
			`UPDATE faults SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ?
			 WHERE id = ? AND archived_at IS ${archived ? 'NULL' : 'NOT NULL'}`
		)
		.bind(archived ? now.toISOString() : null, archived ? by : null, now.toISOString(), by, id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, archived ? 'fault.archive' : 'fault.unarchive', { id });
	return true;
}
