// This Sunday's boards on the day: which phase each service is in (before, pre-flight, live,
// done) and, for pre-flight, who is here, whose station is ready and how far their checklist
// is. The checklist is a count only: ready is never forced by it.
import { LIVE_MINUTES, serviceMinutes } from '#lib/service-status.js';
import { PACK_MINUTES, churchSecondsOfDay } from '#lib/console.js';
import { onRun } from '#lib/run-name.js';
import { PREFLIGHT_MINUTES, type BoardPhase, type StationCheck } from '#lib/live-run.js';
import type { ServiceName } from '#lib/team.js';
import { listChecklists, stepIdAt, stepKey, ticksFor } from './db.js';
import { markKey, preflightOn, runsOn } from './live.js';
import type { TeamGroup, TeamRow, ThisSundayData } from './team-sundays.js';
import { timeIn } from '#lib/special-services.js';

export interface ServiceDay {
	service: ServiceName;
	phase: BoardPhase;
	/** By role ("Sound", "Camera"...), only during pre-flight. */
	stations: Record<string, StationCheck>;
}

/** The phase from the clock and the runs: a live run wins, then a finished one or the clock. */
export function phaseOf(
	now: Date,
	date: string,
	time: string | null,
	run: 'live' | 'ended' | null
): BoardPhase {
	if (run === 'live') return 'live';
	const c = churchSecondsOfDay(now);
	if (c.date > date) return 'done';
	if (c.date < date) return 'before';
	if (run === 'ended') return 'done';
	if (!time) return 'before';
	const start = serviceMinutes(time) * 60;
	if (c.seconds >= start + (LIVE_MINUTES + PACK_MINUTES) * 60) return 'done';
	return c.seconds >= start - PREFLIGHT_MINUTES * 60 ? 'preflight' : 'before';
}

/** When a board's service starts: a special service's time is in its note, never Setup's. */
export const startOf = (row: Pick<TeamRow, 'special' | 'note'>, g: Pick<TeamGroup, 'time'>) =>
	row.special ? timeIn(row.note) || g.time : g.time;

/**
 * One entry per (row, service) on This Sunday, keyed `rowId|service`, plus the same days by the
 * clock alone (`byClock`: a run ended by mistake does not count, so it can be called again).
 * One set of queries serves both, so a caller's page does not load the day three times.
 */
export async function loadServiceDays(
	db: D1Database,
	team: ThisSundayData,
	now = new Date()
): Promise<{ day: Record<string, ServiceDay>; byClock: Record<string, ServiceDay> }> {
	const day: Record<string, ServiceDay> = {};
	const byClock: Record<string, ServiceDay> = {};
	if (!team.date) return { day, byClock };
	const [runs, checks, lists] = await Promise.all([
		runsOn(db, team.date, now),
		preflightOn(db, team.date),
		listChecklists(db)
	]);
	const ticks = new Map<string, Set<string>>();
	for (const row of team.rows) {
		for (const g of row.groups) {
			const service = g.service;
			const time = startOf(row, g);
			// The row and the service both: two services on one date never share a run, and an ordinary
			// Sunday's one row holds two.
			const last = runs.filter((r) => r.serviceId === row.id && onRun(r.service, service)).at(-1);
			const phase = phaseOf(now, team.date, time, last?.state ?? null);
			const stations: Record<string, StationCheck> = {};
			if (phase === 'preflight') {
				for (const m of g.members) {
					if (m.needed) continue;
					const key = row.id + '|' + m.name;
					let mine = ticks.get(key);
					if (!mine) {
						mine = new Set(await ticksFor(db, m.name, row.id));
						ticks.set(key, mine);
					}
					const list = lists.find((l) => l.service === service && l.role === m.role);
					const mark = checks.find(
						(c) => c.person === m.name && c.service === markKey(row, service)
					);
					stations[m.role] = {
						here: !!mark,
						ready: !!mark?.readyAt,
						steps: list?.steps.length ?? 0,
						ticked:
							list?.steps.filter((_, i) => mine.has(stepKey(service, m.role, stepIdAt(list, i))))
								.length ?? 0
					};
				}
			}
			const k = row.id + '|' + service;
			day[k] = { service, phase, stations };
			byClock[k] = { service, phase: phaseOf(now, team.date, time, null), stations: {} };
		}
	}
	return { day, byClock };
}

/** One entry per (row, service) on This Sunday, keyed `rowId|service`. */
export async function loadServiceDay(
	db: D1Database,
	team: ThisSundayData,
	now = new Date(),
	opts: { ignoreRuns?: boolean } = {}
): Promise<Record<string, ServiceDay>> {
	const { day, byClock } = await loadServiceDays(db, team, now);
	return opts.ignoreRuns ? byClock : day;
}
