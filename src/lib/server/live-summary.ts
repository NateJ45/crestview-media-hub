// The run afterwards: the planned order against actual times, the faults logged while it ran
// and the show report. `lastRunSummary` is the one function other features should read (for
// example a Monday recap): docs/REFERENCE.md "Live Sunday mode", "The last run's summary". It carries no
// names, so it can be shown to the whole team.
import { itemAt, runItems, timelineRows, type EndReason, type TimelineRow } from '#lib/live-run.js';
import type { ServiceName } from '#lib/team.js';
import { getRun, listRuns, visitsOf, type Run, type Visit } from './live.js';

export interface RunFault {
	id: string;
	what: string;
	/** The item that was on when it was logged, 0-based, and its title. */
	item: number | null;
	itemTitle: string;
	stopping: boolean;
	fixed: boolean;
}

export interface RunSummary {
	id: string;
	date: string;
	service: ServiceName;
	/** A special service's own name (`runName`); '' = the service's. */
	name: string;
	state: 'live' | 'ended';
	startedAt: string;
	endedAt: string | null;
	endReason: EndReason | null;
	/** Whole minutes from Start to the end (or to now). */
	minutes: number;
	/** Items in the planned order, how many were reached, and the ones that were not. */
	planned: number;
	reached: number;
	skipped: string[];
	rows: TimelineRow[];
	faults: RunFault[];
	/** Times the call changed hands. */
	takeovers: number;
	report: { good: string; bad: string; fix: string } | null;
}

/** Faults logged while the run was on (any card, any screen), each with the item that was on. */
export async function runFaults(db: D1Database, run: Run, visits: Visit[]): Promise<RunFault[]> {
	const { results } = await db
		.prepare(
			`SELECT id, what, stopping, state, created_at FROM faults
			 WHERE archived_at IS NULL AND created_at >= ? AND created_at <= ? ORDER BY created_at`
		)
		.bind(run.startedAt, run.endedAt ?? '9999')
		.all<{ id: string; what: string; stopping: number; state: string; created_at: string }>();
	const items = runItems(run.order);
	return results.map((f) => {
		const item = itemAt(visits, f.created_at);
		return {
			id: f.id,
			what: f.what,
			item,
			itemTitle: item === null ? '' : (items[item]?.title ?? ''),
			stopping: f.stopping === 1,
			fixed: f.state === 'fixed'
		};
	});
}

export async function summarise(db: D1Database, run: Run, now = new Date()): Promise<RunSummary> {
	const visits = await visitsOf(db, run.id);
	const until = run.endedAt ?? now.toISOString();
	const rows = timelineRows(runItems(run.order), visits, until);
	return {
		id: run.id,
		date: run.date,
		service: run.service,
		name: run.name,
		state: run.state,
		startedAt: run.startedAt,
		endedAt: run.endedAt,
		endReason: run.endReason,
		minutes: Math.max(0, Math.round((Date.parse(until) - Date.parse(run.startedAt)) / 60_000)),
		planned: rows.length,
		reached: rows.filter((r) => r.visits > 0).length,
		skipped: rows.filter((r) => r.visits === 0).map((r) => r.title),
		rows,
		faults: await runFaults(db, run, visits),
		takeovers: run.takeovers.length,
		report: run.report ? { good: run.report.good, bad: run.report.bad, fix: run.report.fix } : null
	};
}

export async function runSummary(
	db: D1Database,
	id: string,
	now = new Date()
): Promise<RunSummary | null> {
	const run = await getRun(db, id, now);
	return run ? summarise(db, run, now) : null;
}

/** The most recently started run that has ended, or null when no service has been called. */
export async function lastRunSummary(db: D1Database, now = new Date()): Promise<RunSummary | null> {
	const run = (await listRuns(db, 5, now)).find((r) => r.state === 'ended');
	return run ? summarise(db, run, now) : null;
}
