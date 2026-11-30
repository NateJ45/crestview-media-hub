// What one viewer's screen is told about the live run (GET /live/state). The sidecar never
// carries any of this: it only says "something changed", and each screen asks here, behind
// `live.follow`. Names are cut to first names for everyone; flags go to callers, and to the
// person who raised one.
import { can, type AnyRole } from '#lib/capabilities.js';
import { runItems, type LiveState, type LiveStation } from '#lib/live-run.js';
import { JOBS, type JobTone, type ServiceName } from '#lib/team.js';
import { NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';
import { getService } from './db.js';
import {
	callerAway,
	currentRun,
	followingNow,
	openFlags,
	touchPresence,
	visitsOf
} from './live.js';
import { firstName } from './worship-view.js';

export interface LiveViewer {
	rota: string | null;
	roles: readonly AnyRole[];
}

/** The jobs this person holds on one service of one rota row (none for the worship team). */
export async function jobsOnService(
	db: D1Database,
	viewer: LiveViewer,
	serviceId: string,
	service: ServiceName
): Promise<{ tone: JobTone; role: string }[]> {
	if (!viewer.rota || !serviceId || !can(viewer.roles, 'team.enter')) return [];
	const row = await getService(db, serviceId);
	if (!row) return [];
	return (Object.keys(row.slots) as SlotKey[])
		.filter((k) => row.slots[k] === viewer.rota && JOBS[k].service === service)
		.map((k) => ({ tone: JOBS[k].tone, role: JOBS[k].role }));
}

export async function liveState(
	db: D1Database,
	viewer: LiveViewer,
	now = new Date()
): Promise<LiveState> {
	const canCall = can(viewer.roles, 'live.call');
	const run = await currentRun(db, now);
	const base = { now: now.toISOString(), canCall };
	if (!run) return { ...base, run: null, flags: [], mine: [], stations: [] };
	const [visits, flags, mine] = await Promise.all([
		visitsOf(db, run.id),
		run.state === 'live' ? openFlags(db, run.id) : Promise.resolve([]),
		jobsOnService(db, viewer, run.serviceId, run.service)
	]);
	// Someone with a job on this service who has the screen open counts as following; the caller
	// reads the strip. Church staff and the worship team have no job here, so nothing is stored.
	if (run.state === 'live' && mine.length && viewer.rota)
		await touchPresence(db, run.id, viewer.rota, now);
	const stations =
		canCall && run.state === 'live' ? await stationsOf(db, run, now) : ([] as LiveStation[]);
	const count = runItems(run.order).length;
	// Church staff and the worship team are keyed apart from the Roster: their typed name must
	// never match a flag or a caller.
	const rota = can(viewer.roles, 'team.enter') ? viewer.rota : null;
	return {
		...base,
		mine: mine.map((m) => m.tone),
		stations,
		run: {
			id: run.id,
			rev: run.rev,
			date: run.date,
			service: run.service,
			state: run.state,
			order: run.order,
			current: Math.min(run.current, count - 1),
			standby: run.standby,
			caller: firstName(run.caller),
			callerAway: callerAway(run, now),
			youAreCaller: !!rota && canCall && run.caller === rota,
			startedAt: run.startedAt,
			itemStartedAt: visits.at(-1)?.startedAt ?? run.startedAt,
			endedAt: run.endedAt,
			endReason: run.endReason
		},
		flags: flags
			.filter((f) => canCall || f.person === rota)
			.map((f) => ({
				id: f.id,
				first: firstName(f.person),
				job: f.job,
				item: f.item,
				mine: f.person === rota
			}))
	};
}

/** Every job on the run's service, with its person's first name and whether their screen is on. */
async function stationsOf(
	db: D1Database,
	run: { id: string; serviceId: string; service: ServiceName; caller: string },
	now: Date
): Promise<LiveStation[]> {
	const [row, seen] = await Promise.all([
		getService(db, run.serviceId),
		followingNow(db, run.id, now)
	]);
	if (!row) return [];
	return (Object.keys(row.slots) as SlotKey[])
		.filter((k) => JOBS[k].service === run.service && row.slots[k] !== NOT_NEEDED)
		.map((k) => {
			const name = row.slots[k] ?? '';
			return {
				role: JOBS[k].role,
				tone: JOBS[k].tone,
				first: firstName(name),
				following: !!name && (name === run.caller || seen.has(name))
			};
		});
}
