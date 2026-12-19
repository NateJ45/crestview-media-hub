// Media requests: ask the Media Team for something and follow your own requests (everyone with
// `requests.send`, church staff too); people with `requests.manage` also get the board (new,
// accepted, in progress, delivered, not this time) here, in place of the old /admin/requests.
// App-owned in D1 (src/lib/server/media-requests.ts); nothing goes to the Sheet and nobody is
// emailed. The board and what it needs are left out of the data for anyone else. Layout guards do
// not cover form actions: each action checks its capability again.
import { loadRequestsPage, requestActions } from '#lib/server/media-requests-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	return loadRequestsPage(locals, url);
};

export const actions: Actions = requestActions;
