// What a page that can follow a live run loads with it, so the first paint already shows the
// run (no flash, no shift): the viewer's state, and for a caller the services of today that can
// still be called, with their pre-flight line.
import { preflightSummary, type LiveState } from '#lib/live-run.js';
import type { ServiceName } from '#lib/team.js';
import { todayIso } from './db.js';
import { loadServiceDays } from './live-board.js';
import { currentRun } from './live.js';
import { runTargets } from './live-plan.js';
import { liveState, type LiveViewer } from './live-view.js';
import { currentTeamDay, loadThisSunday, type ThisSundayData } from './team-sundays.js';

export interface LiveStart {
	/** The row and the service (`editorKey`): what Start sends. */
	key: string;
	service: ServiceName;
	/** A special service's own name; '' = the service's. */
	name: string;
	time: string | null;
	/** The pre-flight line ("5 of 6 here, 4 ready"), while pre-flight is open. */
	note?: string;
}

type Days = Awaited<ReturnType<typeof loadServiceDays>>;

/**
 * Today's services that have not finished by the clock (a run ended early can start again).
 * `days` is the day's boards when the page already loaded them: the queries run once, and not
 * at all when nothing is on today.
 */
export async function liveStarts(
	db: D1Database,
	team: ThisSundayData,
	now = new Date(),
	days?: Days
): Promise<LiveStart[]> {
	if (team.date !== todayIso(now)) return [];
	const { day, byClock } = days ?? (await loadServiceDays(db, team, now));
	return runTargets(team.rows).flatMap((t) => {
		// A special service's seats sit in up to two groups of one row: they start and finish together.
		const groups = t.seats.map((s) => t.serviceId + '|' + s);
		if (groups.some((k) => byClock[k]?.phase === 'done')) return [];
		const row = team.rows.find((r) => r.id === t.serviceId);
		const note = groups.every((k) => day[k]?.phase === 'preflight')
			? preflightSummary(
					(row?.groups ?? [])
						.filter((g) => t.seats.includes(g.service))
						.flatMap((g) =>
							g.members
								.filter((m) => !m.needed)
								.map((m) => ({
									role: m.role,
									check: day[t.serviceId + '|' + g.service].stations[m.role]
								}))
						)
				).words
			: undefined;
		return [{ key: t.key, service: t.service, name: t.name, time: t.time, note }];
	});
}

/**
 * The live state for a page, and for a caller the services to start. A page that already has
 * the team (and its boards) passes them in, so none of it loads twice.
 */
export async function loadLivePage(
	db: D1Database,
	viewer: LiveViewer,
	now = new Date(),
	pre?: { team: ThisSundayData; days?: Days }
): Promise<{ live: LiveState; starts: LiveStart[] }> {
	const live = await liveState(db, viewer, now);
	if (!live.canCall) return { live, starts: [] };
	const team = pre?.team ?? (await loadThisSunday(db, viewer.rota ?? '', todayIso(now)));
	return { live, starts: await liveStarts(db, team, now, pre?.days) };
}

/**
 * The service day a This Sunday page describes. A run being called wins: its own date, whatever
 * the clock says about the services being over (their Setup times can be early). Otherwise the
 * day moves on once every service today is packed down. One answer for the header, the boards,
 * the order and the live card.
 */
export async function liveTeamDay(
	db: D1Database,
	today: string,
	now = new Date()
): Promise<string> {
	const run = await currentRun(db, now);
	return run?.state === 'live' ? run.date : currentTeamDay(db, today, now);
}
