// Booth map plans (D1 `gear_plans`, `gear_plan_checks`, migration 0145; docs/BOOTH-MAP-PLAN.md
// slice 5). App-owned: nothing to the Sheet, nobody emailed. Routes check `gear.read` to read and
// `gear.manage` to change, and pass the rota name as `by`. Archive, never delete; audit rows hold
// ids only. "Mark installed" and "Drop" are each one guarded write, so a double press does nothing.
import { MAP_ID_RE } from '#lib/gear-map.js';
import {
	cleanCheckText,
	cleanPlanInput,
	PLAN_LIMITS,
	type GearPlan,
	type PlanCheck,
	type PlanInput,
	type PlanProblems,
	type PlanStage,
	type PlanSummary
} from '#lib/gear-plan.js';
import { audit } from './db.js';
import { createGear } from './gear.js';

const PLAN_ID_CHARS = '23456789abcdefghjkmnpqrstuvwxyz';
const newId = () =>
	Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => PLAN_ID_CHARS[b % 31]).join('');
const ID_OK = /^[a-z0-9]{4,12}$/;

const firstName = (by: string | null) => (by ?? '').trim().split(/\s+/)[0] ?? '';

interface PlanRow {
	id: string;
	map_id: string;
	name: string;
	stage: string;
	notes: string;
	sheet_url: string;
	updated_by: string;
	updated_at: string;
	checks: number;
	checks_done: number;
}

const COLS = `p.id, p.map_id, p.name, p.stage, p.notes, p.sheet_url, p.updated_by, p.updated_at,
	(SELECT COUNT(*) FROM gear_plan_checks c WHERE c.plan_id = p.id AND c.archived_at IS NULL) AS checks,
	(SELECT COUNT(*) FROM gear_plan_checks c WHERE c.plan_id = p.id AND c.archived_at IS NULL AND c.done_at IS NOT NULL) AS checks_done`;

const toSummary = (r: PlanRow): PlanSummary => ({
	id: r.id,
	mapId: r.map_id,
	name: r.name,
	stage: r.stage as PlanStage,
	updatedAt: r.updated_at,
	checks: r.checks,
	checksDone: r.checks_done
});

/** Live plans, newest change first: one map's, or all of them. Dropped and installed ones last. */
export async function listPlans(
	db: D1Database,
	opts: { mapId?: string; archived?: boolean } = {}
): Promise<PlanSummary[]> {
	const { results } = await db
		.prepare(
			`SELECT ${COLS} FROM gear_plans p WHERE p.archived_at IS ${opts.archived ? 'NOT NULL' : 'NULL'}
			 ${opts.mapId ? 'AND p.map_id = ?' : ''}
			 ORDER BY CASE WHEN p.stage IN ('installed', 'dropped') THEN 1 ELSE 0 END, p.updated_at DESC`
		)
		.bind(...(opts.mapId ? [opts.mapId] : []))
		.all<PlanRow>();
	return results.map(toSummary);
}

/** The plans the viewer can light: open ones only. */
export async function openPlansFor(db: D1Database, mapId: string): Promise<PlanSummary[]> {
	return (await listPlans(db, { mapId })).filter(
		(p) => p.stage !== 'installed' && p.stage !== 'dropped'
	);
}

export async function getPlan(db: D1Database, id: string): Promise<GearPlan | null> {
	if (!ID_OK.test(id)) return null;
	const row = await db
		.prepare(`SELECT ${COLS} FROM gear_plans p WHERE p.id = ? AND p.archived_at IS NULL`)
		.bind(id)
		.first<PlanRow>();
	if (!row) return null;
	const { results } = await db
		.prepare(
			`SELECT id, text, done_by, done_at FROM gear_plan_checks
			 WHERE plan_id = ? AND archived_at IS NULL ORDER BY rowid`
		)
		.bind(id)
		.all<{ id: string; text: string; done_by: string | null; done_at: string | null }>();
	const checkList: PlanCheck[] = results.map((c) => ({
		id: c.id,
		text: c.text,
		doneBy: firstName(c.done_by),
		doneAt: c.done_at ?? ''
	}));
	return {
		...toSummary(row),
		notes: row.notes,
		sheetUrl: row.sheet_url,
		updatedBy: firstName(row.updated_by),
		checkList
	};
}

export type PlanWrite =
	| { ok: true; id: string; updatedAt: string }
	| { ok: false; problems: PlanProblems }
	| { ok: false; missing: true }
	| { ok: false; stale: true };

/** A new plan for a live map (`id` empty), or a change to an open plan guarded by `expected`. */
export async function savePlan(
	db: D1Database,
	by: string,
	args: { id: string; mapId: string; input: PlanInput; expected: string },
	now = new Date()
): Promise<PlanWrite> {
	const r = cleanPlanInput(args.input);
	if (!r.ok) return { ok: false, problems: r.problems };
	const v = r.value;
	const at = now.toISOString();
	if (!args.id) {
		if (!MAP_ID_RE.test(args.mapId)) return { ok: false, missing: true };
		const map = await db
			.prepare(`SELECT id FROM gear_maps WHERE id = ? AND archived_at IS NULL`)
			.bind(args.mapId)
			.first();
		if (!map) return { ok: false, missing: true };
		let id = newId();
		while (await db.prepare(`SELECT id FROM gear_plans WHERE id = ?`).bind(id).first())
			id = newId();
		await db
			.prepare(
				`INSERT INTO gear_plans (id, map_id, name, stage, notes, sheet_url, created_by, created_at, updated_by, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(id, args.mapId, v.name, v.stage, v.notes, v.sheetUrl, by, at, by, at)
			.run();
		await audit(db, by, 'gear.plan.add', { id, map: args.mapId });
		return { ok: true, id, updatedAt: at };
	}
	if (!ID_OK.test(args.id)) return { ok: false, missing: true };
	const done = await db
		.prepare(
			`UPDATE gear_plans SET name = ?, stage = ?, notes = ?, sheet_url = ?, updated_by = ?, updated_at = ?
			 WHERE id = ? AND updated_at = ? AND archived_at IS NULL AND stage IN ('idea', 'agreed', 'ordered')`
		)
		.bind(v.name, v.stage, v.notes, v.sheetUrl, by, at, args.id, args.expected)
		.run();
	if (!done.meta?.changes) {
		const exists = await db
			.prepare(`SELECT id FROM gear_plans WHERE id = ? AND archived_at IS NULL`)
			.bind(args.id)
			.first();
		return exists ? { ok: false, stale: true } : { ok: false, missing: true };
	}
	await audit(db, by, 'gear.plan.save', { id: args.id });
	return { ok: true, id: args.id, updatedAt: at };
}

/** Add a line to "To check before ordering". */
export async function addCheck(
	db: D1Database,
	by: string,
	planId: string,
	text: string,
	now = new Date()
): Promise<{ ok: true; id: string } | { ok: false; problem: string }> {
	const t = cleanCheckText(text);
	if (!t)
		return { ok: false, problem: `Write the check in up to ${PLAN_LIMITS.check} characters.` };
	if (!ID_OK.test(planId)) return { ok: false, problem: 'That plan is gone.' };
	const plan = await db
		.prepare(`SELECT id FROM gear_plans WHERE id = ? AND archived_at IS NULL`)
		.bind(planId)
		.first();
	if (!plan) return { ok: false, problem: 'That plan is gone.' };
	const n = await db
		.prepare(`SELECT COUNT(*) AS n FROM gear_plan_checks WHERE plan_id = ? AND archived_at IS NULL`)
		.bind(planId)
		.first<{ n: number }>();
	if ((n?.n ?? 0) >= PLAN_LIMITS.checks)
		return { ok: false, problem: `Up to ${PLAN_LIMITS.checks} checks on a plan.` };
	const id = newId();
	await db
		.prepare(
			`INSERT INTO gear_plan_checks (id, plan_id, text, created_by, created_at) VALUES (?, ?, ?, ?, ?)`
		)
		.bind(id, planId, t, by, now.toISOString())
		.run();
	await audit(db, by, 'gear.plan.check.add', { plan: planId, id });
	return { ok: true, id };
}

/** Tick or untick one check (one guarded write each way). */
export async function setCheckDone(
	db: D1Database,
	by: string,
	planId: string,
	checkId: string,
	done: boolean,
	now = new Date()
): Promise<boolean> {
	if (!ID_OK.test(planId) || !ID_OK.test(checkId)) return false;
	const r = await db
		.prepare(
			done
				? `UPDATE gear_plan_checks SET done_by = ?, done_at = ? WHERE id = ? AND plan_id = ? AND archived_at IS NULL AND done_at IS NULL`
				: `UPDATE gear_plan_checks SET done_by = NULL, done_at = NULL WHERE id = ? AND plan_id = ? AND archived_at IS NULL AND done_at IS NOT NULL`
		)
		.bind(...(done ? [by, now.toISOString(), checkId, planId] : [checkId, planId]))
		.run();
	if (r.meta?.changes)
		await audit(db, by, done ? 'gear.plan.check.tick' : 'gear.plan.check.untick', {
			plan: planId,
			id: checkId
		});
	return !!r.meta?.changes;
}

export async function archiveCheck(
	db: D1Database,
	by: string,
	planId: string,
	checkId: string,
	now = new Date()
): Promise<boolean> {
	if (!ID_OK.test(planId) || !ID_OK.test(checkId)) return false;
	const r = await db
		.prepare(
			`UPDATE gear_plan_checks SET archived_at = ? WHERE id = ? AND plan_id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), checkId, planId)
		.run();
	if (r.meta?.changes)
		await audit(db, by, 'gear.plan.check.archive', { plan: planId, id: checkId });
	return !!r.meta?.changes;
}

export type PlanEnd = { ok: true; created: number } | { ok: false; reason: 'missing' | 'already' };

interface PartRow {
	id: string;
	gear_id?: string;
	label?: string;
	status: string;
}

/**
 * Mark a plan installed. One guarded write moves the plan from idea, agreed or ordered to
 * installed (a second press finds nothing to move and does nothing). Then its planned boxes and
 * lines become installed, its retiring ones are archived (and any line left touching an archived
 * box), and a planned box with no gear item gets one (name, kind "other", room of the map).
 */
export async function markInstalled(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<PlanEnd> {
	if (!ID_OK.test(id)) return { ok: false, reason: 'missing' };
	const at = now.toISOString();
	const plan = await db
		.prepare(
			`SELECT p.map_id, p.stage, m.room FROM gear_plans p JOIN gear_maps m ON m.id = p.map_id WHERE p.id = ? AND p.archived_at IS NULL`
		)
		.bind(id)
		.first<{ map_id: string; stage: string; room: string }>();
	if (!plan) return { ok: false, reason: 'missing' };
	const moved = await db
		.prepare(
			`UPDATE gear_plans SET stage = 'installed', updated_by = ?, updated_at = ?
			 WHERE id = ? AND archived_at IS NULL AND stage IN ('idea', 'agreed', 'ordered')`
		)
		.bind(by, at, id)
		.run();
	if (!moved.meta?.changes) return { ok: false, reason: 'already' };

	const { results: planned } = await db
		.prepare(
			`SELECT id, gear_id, label, status FROM gear_map_boxes
			 WHERE map_id = ? AND plan_id = ? AND status = 'planned' AND archived_at IS NULL ORDER BY rowid`
		)
		.bind(plan.map_id, id)
		.all<PartRow>();
	const stmts: D1PreparedStatement[] = [];
	let created = 0;
	for (const b of planned) {
		let gearId = b.gear_id ?? '';
		if (!gearId) {
			const made = await createGear(
				db,
				by,
				{
					name: (b.label ?? '').slice(0, 60) || 'New item',
					kind: 'other',
					job: '',
					room: plan.room,
					purpose: 'Added when a booth map plan was marked installed.',
					guides: [],
					installedYear: now.getFullYear(),
					state: 'working',
					notes: ''
				},
				now
			);
			if (made.ok) {
				gearId = made.id;
				created++;
			}
		}
		stmts.push(
			db
				.prepare(
					`UPDATE gear_map_boxes SET status = 'installed', gear_id = ?, label = ? WHERE id = ? AND map_id = ?`
				)
				.bind(gearId, gearId ? '' : (b.label ?? ''), b.id, plan.map_id)
		);
	}
	stmts.push(
		db
			.prepare(
				`UPDATE gear_map_lines SET status = 'installed' WHERE map_id = ? AND plan_id = ? AND status = 'planned' AND archived_at IS NULL`
			)
			.bind(plan.map_id, id),
		db
			.prepare(
				`UPDATE gear_map_boxes SET archived_at = ? WHERE map_id = ? AND plan_id = ? AND status = 'retiring' AND archived_at IS NULL`
			)
			.bind(at, plan.map_id, id),
		db
			.prepare(
				`UPDATE gear_map_lines SET archived_at = ? WHERE map_id = ? AND plan_id = ? AND status = 'retiring' AND archived_at IS NULL`
			)
			.bind(at, plan.map_id, id),
		// A line left pointing at an archived box goes with it.
		db
			.prepare(
				`UPDATE gear_map_lines SET archived_at = ? WHERE map_id = ? AND archived_at IS NULL
				 AND (from_box IN (SELECT id FROM gear_map_boxes WHERE map_id = ? AND archived_at IS NOT NULL)
				   OR to_box IN (SELECT id FROM gear_map_boxes WHERE map_id = ? AND archived_at IS NOT NULL))`
			)
			.bind(at, plan.map_id, plan.map_id, plan.map_id),
		db
			.prepare(`UPDATE gear_maps SET updated_by = ?, updated_at = ? WHERE id = ?`)
			.bind(by, at, plan.map_id)
	);
	await db.batch(stmts);
	await audit(db, by, 'gear.plan.installed', { id, map: plan.map_id, created });
	return { ok: true, created };
}

/** Drop a plan: its planned parts are archived and its retiring parts read as installed again. */
export async function dropPlan(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<PlanEnd> {
	if (!ID_OK.test(id)) return { ok: false, reason: 'missing' };
	const at = now.toISOString();
	const plan = await db
		.prepare(`SELECT map_id FROM gear_plans WHERE id = ? AND archived_at IS NULL`)
		.bind(id)
		.first<{ map_id: string }>();
	if (!plan) return { ok: false, reason: 'missing' };
	const moved = await db
		.prepare(
			`UPDATE gear_plans SET stage = 'dropped', updated_by = ?, updated_at = ?
			 WHERE id = ? AND archived_at IS NULL AND stage IN ('idea', 'agreed', 'ordered')`
		)
		.bind(by, at, id)
		.run();
	if (!moved.meta?.changes) return { ok: false, reason: 'already' };
	await db.batch([
		db
			.prepare(
				`UPDATE gear_map_boxes SET archived_at = ? WHERE map_id = ? AND plan_id = ? AND status = 'planned' AND archived_at IS NULL`
			)
			.bind(at, plan.map_id, id),
		db
			.prepare(
				`UPDATE gear_map_lines SET archived_at = ? WHERE map_id = ? AND plan_id = ? AND status = 'planned' AND archived_at IS NULL`
			)
			.bind(at, plan.map_id, id),
		db
			.prepare(
				`UPDATE gear_map_boxes SET status = 'installed', plan_id = '' WHERE map_id = ? AND plan_id = ? AND status = 'retiring' AND archived_at IS NULL`
			)
			.bind(plan.map_id, id),
		db
			.prepare(
				`UPDATE gear_map_lines SET status = 'installed', plan_id = '' WHERE map_id = ? AND plan_id = ? AND status = 'retiring' AND archived_at IS NULL`
			)
			.bind(plan.map_id, id),
		db
			.prepare(
				`UPDATE gear_map_lines SET archived_at = ? WHERE map_id = ? AND archived_at IS NULL
			 AND (from_box IN (SELECT id FROM gear_map_boxes WHERE map_id = ? AND archived_at IS NOT NULL)
			   OR to_box IN (SELECT id FROM gear_map_boxes WHERE map_id = ? AND archived_at IS NOT NULL))`
			)
			.bind(at, plan.map_id, plan.map_id, plan.map_id),
		db
			.prepare(`UPDATE gear_maps SET updated_by = ?, updated_at = ? WHERE id = ?`)
			.bind(by, at, plan.map_id)
	]);
	await audit(db, by, 'gear.plan.dropped', { id, map: plan.map_id });
	return { ok: true, created: 0 };
}

/** Archive a plan that is over (installed or dropped) so it leaves the list. */
export async function archivePlan(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<boolean> {
	if (!ID_OK.test(id)) return false;
	const r = await db
		.prepare(
			`UPDATE gear_plans SET archived_at = ?, archived_by = ? WHERE id = ? AND archived_at IS NULL AND stage IN ('installed', 'dropped')`
		)
		.bind(now.toISOString(), by, id)
		.run();
	if (r.meta?.changes) await audit(db, by, 'gear.plan.archive', { id });
	return !!r.meta?.changes;
}
