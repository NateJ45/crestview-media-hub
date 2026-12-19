// The one help door (docs/ACADEMY-PLAN.md phase 1): every "Something's wrong?" in the hub lands
// here. Three layers: the panic cards (the viewer's own job first), "Look it up" (the
// troubleshooting guides for their jobs), and "Report it" (the problem form).
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { inCreativeWorkspace } from '#lib/server/nav-team.js';
import { personKey } from '#lib/server/person-key.js';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { myReports } from '#lib/server/my-faults.js';
import { todayIso } from '#lib/server/db.js';
import { loadPanicDeck, viewerJobs } from '#lib/server/panic-cards.js';
import { panicListActions, panicListLoad, wantsCards } from '#lib/server/panic-list-route.js';
import { fixesFor } from '#lib/team-morning.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	// Creative help instead: always without booth gear, and by default in the Creative workspace
	// (a link to a booth card still opens the card).
	if (
		can(locals.roles, 'shoots.read') &&
		(!can(locals.roles, 'gear.read') ||
			(!url.searchParams.has('card') &&
				!url.searchParams.has('view') &&
				(await inCreativeWorkspace(
					env.DB,
					{ roles: locals.roles, person: personKey(locals) },
					'/my/help'
				))))
	)
		redirect(303, '/my/help/creative');
	const { rota } = requireCan(locals, 'gear.read', url);
	const jobs = await viewerJobs(env.DB, rota, todayIso());
	const [deck, reports, cards] = await Promise.all([
		loadPanicDeck(env.DB, { jobs }),
		// "Your reports": the person's own, never a request value. Needs faults.report.
		can(locals.roles, 'faults.report') ? myReports(env.DB, rota) : Promise.resolve([]),
		// `?view=manage` (step 11, part 3): the leaders' list of cards, only for `panic.edit`.
		wantsCards(locals.roles, url) ? panicListLoad() : null
	]);
	return {
		deck,
		reports,
		start: url.searchParams.get('card'),
		// "Change the cards" is drawn for these people only; `manage` is the list itself, absent for anyone else.
		canEditCards: can(locals.roles, 'panic.edit'),
		...(cards ? { manage: { cards } } : {}),
		// Your jobs' most asked guides; with no Sunday ahead, the sound and slides ones.
		fixes: fixesFor(jobs.length ? jobs : ['sound', 'pp'])
	};
};

// The cards list's archive and bring back (`panic.edit`, checked again in each).
export const actions: Actions = panicListActions;
