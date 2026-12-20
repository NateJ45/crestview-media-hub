// What one viewer's screen is told about the live run (GET /live/state). The sidecar never
// carries any of this: it only says "something changed", and each screen asks here, behind
// `live.follow`. Names are cut to first names for everyone; flags go to callers, and to the
// person who raised one.
import { sundayShelved } from '#lib/sunday-shelf.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import { onRun } from '#lib/run-name.js';
import { runItems, type LiveState, type LiveStation } from '#lib/live-run.js';
import { JOBS, type JobTone, type ServiceName } from '#lib/team.js';
import { NOT_NEEDED } from '#lib/rota-types.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { allSlots, parseSlot } from '#lib/slots.js';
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
import { boothNow } from './booth.js';
import { liveOffer } from '#lib/booth.js';

export interface LiveViewer {
	rota: string | null;
	roles: readonly AnyRole[];
}

/**
 * The jobs this person holds on one service of one rota row (none for the worship team). For a
 * special service, every job they hold on its row.
 */
export async function jobsOnService(
	db: D1Database,
	viewer: LiveViewer,
	serviceId: string,
	service: ServiceName
): Promise<{ tone: JobTone; role: string }[]> {
	if (!viewer.rota || !serviceId || !can(viewer.roles, 'team.enter')) return [];
	const row = await getService(db, serviceId);
	if (!row) return [];
	return allSlots(row.slots)
		.filter((k) => row.slots[k] === viewer.rota && onRun(service, JOBS[k].service))
		.map((k) => ({ tone: JOBS[k].tone, role: JOBS[k].role }));
}

export async function liveState(
	db: D1Database,
	viewer: LiveViewer,
	now = new Date()
): Promise<LiveState> {
	// Shelved (sunday-shelf.ts): nobody is a caller, so no Start, Go, End or show report is drawn.
	const canCall = !sundayShelved('live-run') && can(viewer.roles, 'live.call');
	// The booth links (#lib/booth.ts): one read beside the run, only for people who see lamps or
	// call; a failed read is no lamps, never a broken page.
	const seesBooth = can(viewer.roles, 'booth.status');
	const boothP = seesBooth || canCall ? boothNow(db, now).catch(() => null) : null;
	const [run, boothState] = await Promise.all([currentRun(db, now), boothP]);
	const booth = seesBooth ? (boothState?.lamps ?? null) : null;
	const base = { now: now.toISOString(), canCall, booth };
	if (!run) return { ...base, run: null, flags: [], mine: [], stations: [], offer: null };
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
	const youAreCaller = !!rota && canCall && run.caller === rota;
	// "Go to <item>?": only for the person calling, only while live. Pressing it is the same
	// guarded Go as the big button (from = the item it saw), so nothing moves by itself.
	const offer =
		youAreCaller && run.state === 'live'
			? liveOffer(
					{
						items: runItems(run.order),
						current: Math.min(run.current, count - 1),
						standby: run.standby
					},
					boothState?.presentation ?? null
				)
			: null;
	return {
		...base,
		offer,
		mine: mine.map((m) => m.tone),
		stations,
		run: {
			id: run.id,
			rev: run.rev,
			date: run.date,
			service: run.service,
			serviceId: run.serviceId,
			name: run.name,
			state: run.state,
			order: run.order,
			current: Math.min(run.current, count - 1),
			standby: run.standby,
			caller: firstName(run.caller),
			callerAway: callerAway(run, now),
			youAreCaller,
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
	return allSlots(row.slots)
		.filter((k) => onRun(run.service, JOBS[k].service) && row.slots[k] !== NOT_NEEDED)
		.map((k) => {
			const name = row.slots[k] ?? '';
			return {
				// A later seat carries its number ("Camera 2"): the strip is keyed by these words.
				role: (parseSlot(k)?.seat ?? 1) > 1 ? SLOT_INFO[k].job : JOBS[k].role,
				tone: JOBS[k].tone,
				first: firstName(name),
				following: !!name && (name === run.caller || seen.has(name))
			};
		});
}
