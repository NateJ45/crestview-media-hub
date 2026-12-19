// The service page: one page per service date, for every team (docs/SERVICE-PAGE-PLAN.md,
// docs/REFERENCE.md "Service page"). Reads `params.date` and no search param: the tab, and the
// service and team choices of later slices, are read in the page (`viewParam`), so changing one
// never goes to the server. What a viewer may not see is left out of each part on the server.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { ACTING_ROLE } from '#lib/capabilities.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { isServiceDate } from '#lib/service-page.js';
import { todayIso } from '#lib/server/db.js';
import { childDay } from '#lib/server/child-day.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { loadServicePage } from '#lib/server/service-page/index.js';
import { filesActions } from '#lib/server/service-page/files-actions.js';
import { bandServiceActions } from '#lib/server/band-desk-actions.js';
import { choirNewActions } from '#lib/server/choir-route.js';
import { leadActions } from '#lib/server/service-page/lead-actions.js';
import { musicActions } from '#lib/server/service-page/music-actions.js';
import { orderActions } from '#lib/server/service-page/order-actions.js';
import { ownActions } from '#lib/server/service-page/own-actions.js';
import { shootsActions } from '#lib/server/service-page/shoots-actions.js';
import { timesActions } from '#lib/server/service-page/times-actions.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url, depends }) => {
	// A guardian looking at a child's hub holds only the capabilities in ACTING_ALLOWED: they open
	// the page by `team.enter` and see the child's own days only (child-day.ts), like This Sunday.
	const acting = locals.roles.includes(ACTING_ROLE);
	const { rota } = requireCan(locals, acting ? 'team.enter' : 'service.read', url);
	// A date that is not a date is a 404, never an error page; a date with no service is a page.
	if (!isServiceDate(params.date)) error(404, 'Not found');
	depends('rota:data', 'live:data');
	const today = todayIso();
	if (acting && (await childDay(env.DB, rota, params.date, today)) !== params.date)
		error(404, 'Not found');
	return loadServicePage(
		env.DB,
		{ roles: locals.roles, rota: rota ?? '', person: personKey(locals), acting },
		params.date,
		today,
		{ arrivals: arrivalsOn(env), bandSalt: env.BETTER_AUTH_SECRET ?? '' }
	);
};

export const actions: Actions = {
	...ownActions,
	...leadActions,
	...bandServiceActions,
	...timesActions,
	...filesActions,
	...shootsActions,
	...orderActions,
	...musicActions,
	// The choir's "They told me" for the Sunday (choir.manage; the same write as the choir list's).
	choirRecord: choirNewActions.choirRecord
};
