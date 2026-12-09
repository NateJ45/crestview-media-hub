// The weekly run of the Sheet's Monday jobs (docs/REFERENCE.md "Housekeeping", step A6). Called
// only from the pull. Runs once on a church Monday: while AV_IN_HUB is off it only counts what it
// would change; while it is on it writes, through av-rota.ts, and counts what it did. The row in
// rota_housekeeping (week and mode) is the once-only claim. Never throws.
import { churchClock } from '#lib/service-status.js';
import { countsOf, planHousekeeping, type HkCounts, type HkPlan } from '#lib/rota-housekeeping.js';
import {
	applyHousekeeping,
	avInHub,
	readAvHousekeeping,
	readAvOverlap,
	type AvEnv
} from './av-rota.js';

export type HkMode = 'report' | 'write';

export interface HkRun {
	weekOf: string;
	mode: HkMode;
	state: 'running' | 'done' | 'failed';
	ranAt: string;
	counts: HkCounts;
}

/** What the job would do today. Reads only. */
export async function housekeepingPlan(db: D1Database, now = new Date()): Promise<HkPlan> {
	return planHousekeeping(await readAvHousekeeping(db), churchClock(now).date);
}

const COLUMNS: [keyof HkCounts, string][] = [
	['sundays', 'sundays'],
	['specials', 'specials'],
	['times', 'times'],
	['leavers', 'leavers'],
	['training', 'training'],
	['tableProblems', 'table_problems'],
	['names', 'names'],
	['emails', 'emails'],
	['wrongJob', 'wrong_job'],
	['noTime', 'no_time'],
	['openJobs', 'open_jobs']
];

/** A run left "running" this long was cut off, and may be taken again. */
const STUCK_MS = 30 * 60_000;

export async function runHousekeeping(
	db: D1Database,
	env: AvEnv,
	now = new Date()
): Promise<HkRun | null> {
	try {
		const today = churchClock(now).date;
		if (new Date(`${today}T12:00:00Z`).getUTCDay() !== 1) return null;
		const mode: HkMode = avInHub(env) ? 'write' : 'report';
		// Writing waits until a pull has stopped the import, so the Sheet cannot copy over it.
		if (mode === 'write' && !(await readAvOverlap(db))?.hubSince) return null;
		const ranAt = now.toISOString();
		const claim = await db
			.prepare(
				`INSERT INTO rota_housekeeping (week_of, mode, state, ran_at) VALUES (?1, ?2, 'running', ?3)
				 ON CONFLICT (week_of, mode) DO UPDATE SET state = 'running', ran_at = ?3
				 WHERE rota_housekeeping.state = 'failed'
				    OR (rota_housekeeping.state = 'running' AND rota_housekeeping.ran_at < ?4)`
			)
			.bind(today, mode, ranAt, new Date(now.getTime() - STUCK_MS).toISOString())
			.run();
		if (!claim.meta.changes) return null;
		let state: HkRun['state'] = 'done';
		let counts: HkCounts | null = null;
		try {
			const plan = await housekeepingPlan(db, now);
			counts = countsOf(plan);
			if (mode === 'write') {
				const done = await applyHousekeeping(db, plan, now);
				counts = { ...counts, ...done.written };
				if (done.failed) state = 'failed';
			}
		} catch (e) {
			console.error('[housekeeping] run failed', (e as Error).message);
			state = 'failed';
		}
		const values = counts ? COLUMNS.map(([key]) => counts[key]) : [];
		await db
			.prepare(
				`UPDATE rota_housekeeping SET state = ?3${
					counts ? COLUMNS.map(([, col], i) => `, ${col} = ?${i + 4}`).join('') : ''
				} WHERE week_of = ?1 AND mode = ?2`
			)
			.bind(today, mode, state, ...values)
			.run();
		return counts ? { weekOf: today, mode, state, ranAt, counts } : null;
	} catch (e) {
		console.error('[housekeeping] failed', (e as Error).message);
		return null;
	}
}

/** The last runs, newest first (a month of them is what A6's go signal reads). */
export async function recentHousekeeping(db: D1Database, limit = 6): Promise<HkRun[]> {
	const { results } = await db
		.prepare(`SELECT * FROM rota_housekeeping ORDER BY week_of DESC, ran_at DESC LIMIT ?`)
		.bind(limit)
		.all<Record<string, unknown>>();
	return results.map((r) => ({
		weekOf: String(r.week_of),
		mode: r.mode as HkMode,
		state: r.state as HkRun['state'],
		ranAt: String(r.ran_at),
		counts: Object.fromEntries(
			COLUMNS.map(([key, col]) => [key, Number(r[col])])
		) as unknown as HkCounts
	}));
}
