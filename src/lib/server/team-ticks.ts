// My checklist: the role checklists for one of a volunteer's Sundays, and the ticks
// (app-owned, D1 checklist_ticks). Ticks can arrive late from a phone that was offline,
// so each change carries the time it was made and only a newer change wins.
import type { Service } from '#lib/rota-types.js';
import { finishedToday } from '#lib/service-day.js';
import { jobsOf, type JobTone } from '#lib/team.js';
import { STEP_ID_RE } from '#lib/checklists.js';
import type { Block } from '#lib/editor/types.js';
import { getMeta, getService, listChecklists, stepIdAt, stepKey, sundaysFor } from './db.js';
import { toCard, type SundayCard } from './team-sundays.js';

export interface TickOp {
	serviceId: string;
	step: string;
	ticked: boolean;
	/** When the change was made on the phone (ISO). */
	at: string;
}

export interface ChecklistStep {
	key: string;
	text: string;
	done: boolean;
}

export interface RoleChecklist {
	service: string;
	role: string;
	tone: JobTone;
	minutes: number | null;
	link: string;
	steps: ChecklistStep[];
	// From a hub checklist document only (absent for the Sheet's copy):
	/** Under each step, by step key: why, a picture, an "If this goes wrong" box. */
	more?: Record<string, Block[]>;
	intro?: Block[];
	after?: Block[];
	/** The guide it belongs to (wiki slug). */
	guide?: string;
	/** Who published it last, and when; the slug to edit it. */
	doc?: { slug: string; by: string; at: string };
}

export interface ChecklistData {
	card: SundayCard | null;
	lists: RoleChecklist[];
	/** Other upcoming Sundays with a job, to switch to. */
	others: { id: string; date: string }[];
	/** Your services today are over, so the list has moved on to your next Sunday. */
	servedToday?: boolean;
}

const STEP_RE =
	/^(Traditional|Contemporary)\|(Stream|Sound|ProPresenter|Camera)\|([a-z0-9]{1,12})$/;
const MAX_OPS = 200;
/** A phone clock a little fast is fine; a change "from the future" is clamped to now. */
const FUTURE_SLACK_MS = 5 * 60_000;

/** Ticked step keys for one person and row (rows with ticked = 1). */
export async function tickedSteps(db: D1Database, person: string, serviceId: string) {
	const { results } = await db
		.prepare(`SELECT step FROM checklist_ticks WHERE person = ? AND service_id = ? AND ticked = 1`)
		.bind(person, serviceId)
		.all<{ step: string }>();
	return new Set(results.map((r) => r.step));
}

/** Check one op from the browser. Returns the cleaned op or null. */
export function cleanOp(raw: unknown, now = Date.now()): TickOp | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const o = raw as Record<string, unknown>;
	if (typeof o.serviceId !== 'string' || !/^\d{4}-\d{2}-\d{2}(#\d{1,2})?$/.test(o.serviceId))
		return null;
	if (typeof o.step !== 'string') return null;
	const m = STEP_RE.exec(o.step);
	if (!m || !STEP_ID_RE.test(m[3])) return null;
	if (typeof o.ticked !== 'boolean') return null;
	const t = typeof o.at === 'string' ? Date.parse(o.at) : NaN;
	if (!Number.isFinite(t)) return null;
	const at = new Date(Math.min(t, now + FUTURE_SLACK_MS)).toISOString();
	return { serviceId: o.serviceId, step: o.step, ticked: o.ticked, at };
}

/**
 * Apply tick changes for `person`. A change lands only on a row the person has a job on,
 * for a step of that job's checklist, and only if it is newer than the stored change.
 * Returns how many were accepted (older ones are ignored, not errors).
 */
export async function applyTicks(
	db: D1Database,
	person: string,
	ops: TickOp[]
): Promise<{ applied: number; rejected: number }> {
	const lists = await listChecklists(db);
	const rows = new Map<string, Service | null>();
	const ok: TickOp[] = [];
	let rejected = 0;
	for (const op of ops.slice(0, MAX_OPS)) {
		if (!rows.has(op.serviceId)) rows.set(op.serviceId, await getService(db, op.serviceId));
		const row = rows.get(op.serviceId);
		const [service, role, id] = op.step.split('|');
		const mine = row
			? jobsOf(row, person).some((j) => j.service === service && j.role === role)
			: false;
		const list = lists.find((c) => c.service === service && c.role === role);
		if (!mine || !list || !list.steps.some((_, i) => stepIdAt(list, i) === id)) {
			rejected++;
			continue;
		}
		ok.push(op);
	}
	rejected += Math.max(0, ops.length - MAX_OPS);
	if (!ok.length) return { applied: 0, rejected };
	await db.batch(
		ok.map((op) =>
			db
				.prepare(
					`INSERT INTO checklist_ticks (person, service_id, step, ticked_at, ticked)
					 VALUES (?, ?, ?, ?, ?)
					 ON CONFLICT (person, service_id, step) DO UPDATE
					 SET ticked = excluded.ticked, ticked_at = excluded.ticked_at
					 WHERE excluded.ticked_at > checklist_ticks.ticked_at`
				)
				.bind(person, op.serviceId, op.step, op.at, op.ticked ? 1 : 0)
		)
	);
	return { applied: ok.length, rejected };
}

/**
 * The checklist page: `id` if given and the person has a job on it, else their next Sunday
 * with a job (not away). A Sunday whose services are over today (packed down) is history, so
 * the page starts from the next one; asking for it by `id` still works.
 */
export async function loadChecklist(
	db: D1Database,
	rota: string,
	today: string,
	id: string | null,
	now = new Date()
): Promise<ChecklistData> {
	const [meta, lists, mine] = await Promise.all([
		getMeta(db),
		listChecklists(db),
		sundaysFor(db, rota, today, 16)
	]);
	const setup = meta?.setup ?? null;
	const withJobs = mine.filter((m) => m.jobs.length > 0 && !m.away).map((m) => m.service);
	const over = withJobs.filter((s) => finishedToday(now, s, setup, rota));
	const ahead = withJobs.filter((s) => !over.includes(s));
	const row = withJobs.find((s) => s.id === id) ?? ahead[0] ?? null;
	if (!row)
		return { card: null, lists: [], others: [], ...(over.length ? { servedToday: true } : {}) };
	const card = toCard(row, rota, setup, lists, today);
	const ticked = await tickedSteps(db, rota, row.id);
	const out: RoleChecklist[] = [];
	for (const j of card.jobs) {
		const c = lists.find((x) => x.service === j.service && x.role === j.role);
		// One list per job: someone holding two seats of it has one set of ticks.
		if (!c || out.some((l) => l.service === c.service && l.role === c.role)) continue;
		out.push({
			service: c.service,
			role: c.role,
			tone: j.tone,
			minutes: c.minutes,
			link: c.link,
			steps: c.steps.map((text, i) => {
				const key = stepKey(c.service, c.role, stepIdAt(c, i));
				return { key, text, done: ticked.has(key) };
			}),
			...(c.doc
				? {
						more: Object.fromEntries(
							c.steps
								.map(
									(_, i) => [stepKey(c.service, c.role, stepIdAt(c, i)), c.more?.[i] ?? []] as const
								)
								.filter(([, b]) => b.length > 0)
						),
						intro: c.intro ?? [],
						after: c.after ?? [],
						guide: c.guide ?? '',
						doc: c.doc
					}
				: {})
		});
	}
	return {
		card,
		lists: out,
		others: ahead.filter((s) => s.id !== row.id).map((s) => ({ id: s.id, date: s.date })),
		...(over.length && !over.includes(row) ? { servedToday: true } : {})
	};
}
