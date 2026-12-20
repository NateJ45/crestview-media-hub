// Church overview: what the pastors see when they sign in. Read only apart from the preacher's OK
// on a sermon clip ("Clips to OK", `#clips`, `clips.approve`; moved here from /admin/clips in
// step 11), no contact details, counts only for enquiries. Coordinators and admins may open it
// too. The only actions are `giveOk` and `takeBackOk` (they check `clips.approve` themselves): the
// pastor's hook lets this path through for those two and nothing else, so never add another action
// here. People who read the worship files but cannot open a service page see them under
// "Worship files" (`#files`), the five weeks /admin/worship showed.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { loadClipsOk, clipsOkActions } from '#lib/server/clips-ok-route.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { staffData } from '#lib/server/staff-data.js';
import { listDecisions, teamHealth } from '#lib/server/rota-health.js';
import { loadWorshipList } from '#lib/server/worship-list.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'staff.overview', url);
	depends('rota:data');
	depends('social:clips');
	const today = todayIso();
	const approve = can(locals.roles, 'clips.approve');
	// Files for the people who read them and have no service page to read them on (managers have it).
	const readFiles = can(locals.roles, 'worship.read') && !can(locals.roles, 'worship.manage');
	// Rota health without names: team numbers, the recruiting goal and where decisions stand.
	const [overview, health, decisions, clips, list] = await Promise.all([
		staffData(env.DB, today),
		teamHealth(env.DB, today),
		listDecisions(env.DB),
		// Sermon clips waiting for the preacher's OK and the ones given it: for who may give it.
		approve ? loadClipsOk(env.DB) : null,
		readFiles ? loadWorshipList(env.DB, false) : null
	]);
	return {
		clipsWaiting: clips?.waiting.length ?? 0,
		clipsHref: approve ? '/admin/staff#clips' : null,
		clips,
		worshipFiles: list?.files ?? null,
		overview,
		health,
		decisions: decisions.map((d) => ({ id: d.id, title: d.title, by: d.by, status: d.status }))
	};
};

export const actions: Actions = clipsOkActions;
