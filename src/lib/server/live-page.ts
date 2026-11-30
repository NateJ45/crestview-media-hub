// What a page that can follow a live run loads with it, so the first paint already shows the
// run (no flash, no shift): the viewer's state, and for a caller the services of today that can
// still be called, with their pre-flight line.
import { preflightSummary, serviceOfGroup, type LiveState } from '#lib/live-run.js';
import type { ServiceName } from '#lib/team.js';
import { todayIso } from './db.js';
import { loadServiceDays } from './live-board.js';
import { liveState, type LiveViewer } from './live-view.js';
import { loadThisSunday, type ThisSundayData } from './team-sundays.js';

export interface LiveStart {
	service: ServiceName;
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
	return team.rows.flatMap((row) =>
		row.groups.flatMap((g) => {
			const service = serviceOfGroup(g.kind);
			const key = row.id + '|' + service;
			if (byClock[key]?.phase === 'done') return [];
			const here = day[key];
			const note =
				here?.phase === 'preflight'
					? preflightSummary(
							g.members
								.filter((m) => !m.needed)
								.map((m) => ({ role: m.role, check: here.stations[m.role] }))
						).words
					: undefined;
			return [{ service, time: g.time, note }];
		})
	);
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
