// The leaders' booth maps and plans (step 11, part 3): one view of the team's Booth map page,
// `/my/gear/map?view=manage`, for `gear.manage` (it was /admin/gear/map and /admin/gear/plans). The
// maps (signal and shot spots, with archive and bring back) and the plans (new, open, done or
// dropped, archive) are loaded here, left out of the page data for anyone without `gear.manage`, and
// every action asks for it again (layout loads do not guard form actions). Nothing here goes to the
// Sheet or emails anyone, there is no price anywhere, and nothing is deleted: archive only. The two
// old addresses keep exporting their own action names from this module, because a tab left open on
// the old build still posts to them.
import { env } from 'cloudflare:workers';
import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { placeNames } from '#lib/catalog.js';
import { MAP_ID_RE } from '#lib/gear-map.js';
import { listGear } from '#lib/server/gear.js';
import { listMaps, setMapArchived } from '#lib/server/gear-maps.js';
import { archivePlan, listPlans, savePlan } from '#lib/server/gear-plans.js';
import { requireCan } from '#lib/server/guards.js';

/** Whether this address asks for the leaders' list: `?view=manage`, and only for `gear.manage`. */
export const wantsManage = (roles: readonly AnyRole[], url: URL): boolean =>
	url.searchParams.get('view') === 'manage' && can(roles, 'gear.manage');

/**
 * The leaders' list: every live map, the archived ones, the rooms for "New map" and the plans.
 * `preset` is "Start a plan" on the map editor's Worth replacing? list (`?map=&name=`): a map that
 * is still there and a first name for the change.
 */
export async function manageLoad(url: URL) {
	const [maps, archived, gear, plans] = await Promise.all([
		listMaps(env.DB),
		listMaps(env.DB, { archived: true }),
		listGear(env.DB),
		listPlans(env.DB)
	]);
	const signal = maps.filter((m) => m.kind !== 'shots');
	const rooms = new Map(signal.map((m) => [m.id, m.room]));
	const presetMap = url.searchParams.get('map') ?? '';
	return {
		maps,
		archived,
		// "New map" asks for a room (gear in it comes across on a copy), the same suggestions as the editor.
		rooms: [...new Set([...placeNames(), ...gear.map((g) => g.room).filter(Boolean)])],
		planMaps: signal.map((m) => ({ id: m.id, room: m.room, name: m.name })),
		plans: plans.map((p) => ({ ...p, room: rooms.get(p.mapId) ?? '' })),
		preset: {
			map: signal.some((m) => m.id === presetMap) ? presetMap : '',
			name: (url.searchParams.get('name') ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, 80)
		}
	};
}
export type ManageData = Awaited<ReturnType<typeof manageLoad>>;

const GONE = 'That map is not there any more. Reload the page.';

/** Archive a map: its room is free for a new one. */
export async function archiveMap({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'gear.manage', url);
	const id = String((await request.formData()).get('id') ?? '');
	if (!MAP_ID_RE.test(id)) return fail(404, { message: GONE });
	return (await setMapArchived(env.DB, rota, id, true))
		? { message: 'Archived. Its room is free for a new map.' }
		: fail(404, { message: GONE });
}

/** Bring an archived map back, unless another map has taken its room. */
export async function unarchiveMap({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'gear.manage', url);
	const id = String((await request.formData()).get('id') ?? '');
	if (!MAP_ID_RE.test(id)) return fail(404, { message: GONE });
	return (await setMapArchived(env.DB, rota, id, false))
		? { message: 'Back on the list.' }
		: fail(409, { message: 'Another map has taken that room. Archive it first.' });
}

/** Start a plan (a named change to one map), then open it in its editor, which stays under /admin/gear/plans. */
export async function addPlan({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'gear.manage', url);
	const f = await request.formData();
	const r = await savePlan(env.DB, rota, {
		id: '',
		mapId: String(f.get('mapId') ?? ''),
		input: { name: String(f.get('name') ?? ''), stage: 'idea', notes: '', sheetUrl: '' },
		expected: ''
	});
	if (r.ok) redirect(303, `/admin/gear/plans/${r.id}`);
	if ('problems' in r) return fail(400, { problems: r.problems });
	return fail(404, { message: 'Pick a map that is still there.' });
}

/** Archive a plan that is installed or dropped. */
export async function archiveDonePlan({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'gear.manage', url);
	const id = String((await request.formData()).get('id') ?? '');
	return (await archivePlan(env.DB, rota, id))
		? { message: 'Archived.' }
		: fail(409, { message: 'Only a plan that is installed or dropped can be archived.' });
}

/** The actions of the team's Booth map page: the plan ones are named for what they act on. */
export const boothMapActions = { archiveMap, unarchiveMap, addPlan, archivePlan: archiveDonePlan };

/** What /admin/gear/map exported: its own names, for a tab left open on the old build. */
export const oldMapActions = { archive: archiveMap, unarchive: unarchiveMap };

/** What /admin/gear/plans exported: its own names, for a tab left open on the old build. */
export const oldPlanActions = { add: addPlan, archive: archiveDonePlan };
