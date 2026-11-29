// What a page that can follow a live run loads with it, so the first paint already shows the
// run (no flash, no shift): the viewer's state, and for a caller the services of today that can
// still be called, with their pre-flight line.
import { preflightSummary, serviceOfGroup, type LiveState } from '#lib/live-run.js';
import type { ServiceName } from '#lib/team.js';
import { todayIso } from './db.js';
import { loadServiceDay } from './live-board.js';
import { liveState, type LiveViewer } from './live-view.js';
import { loadThisSunday, type ThisSundayData } from './team-sundays.js';

export interface LiveStart {
	service: ServiceName;
	time: string | null;
	/** The pre-flight line ("5 of 6 here, 4 ready"), while pre-flight is open. */
	note?: string;
}

/** Today's services that have not finished by the clock (a run ended early can start again). */
export async function liveStarts(
	db: D1Database,
	team: ThisSundayData,
	now = new Date()
): Promise<LiveStart[]> {
	if (team.date !== todayIso(now)) return [];
	const day = await loadServiceDay(db, team, now);
	// The clock alone, so a service ended by mistake can still be called again.
	const byClock = await loadServiceDay(db, team, now, { ignoreRuns: true });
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

export async function loadLivePage(
	db: D1Database,
	viewer: LiveViewer,
	now = new Date()
): Promise<{ live: LiveState; starts: LiveStart[] }> {
	const live = await liveState(db, viewer, now);
	const starts = live.canCall
		? await liveStarts(db, await loadThisSunday(db, viewer.rota ?? '', todayIso(now)), now)
		: [];
	return { live, starts };
}
