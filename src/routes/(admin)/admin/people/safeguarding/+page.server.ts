// Safeguarding: one leaders' page with up to three parts, Dates, Under 18s and Linked children (step 11,
// part 2; src/lib/server/safeguarding-route.ts has the parts and their rules). Open to anyone with one of
// the three capabilities, each part only for its own, in the data and again in every action. The Dates
// fields keep the shapes the page always returned; the other two parts are new fields (`under18`,
// `children`). The old addresses forward here and keep exporting their own actions.
import {
	childrenDesk,
	childrenNamedActions,
	datesActions,
	datesDesk,
	requireSafeguarding,
	safeguardingParts,
	under18Desk
} from '#lib/server/safeguarding-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireSafeguarding(locals, url);
	depends('rota:data');
	const [dates, under18, children] = await Promise.all([
		datesDesk(locals),
		under18Desk(locals),
		childrenDesk(locals)
	]);
	return {
		parts: safeguardingParts(locals.roles),
		...(dates ?? {}),
		/** The Dates fields once more as one object, for the screen (the same data, sent once). */
		datesDesk: dates,
		under18,
		children
	};
};

export const actions: Actions = {
	// Dates (`safeguarding.manage`), under the names the page has always had.
	...datesActions,
	// Linked children (`guardians.manage`, and never for a guardian acting as the child).
	...childrenNamedActions
};
