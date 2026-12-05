// A team member's media requests: ask the Media Team for something and follow your own
// requests. App-owned in D1 (src/lib/server/media-requests.ts); nothing goes to the Sheet and
// nobody is emailed. Leaders run the board at /admin/requests.
import { loadMineData, sendAction, withdrawAction } from '#lib/server/media-requests-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	return loadMineData(locals, url);
};

export const actions: Actions = {
	send: ({ request, locals, url }) => sendAction(request, locals, url),
	withdraw: ({ request, locals, url }) => withdrawAction(request, locals, url)
};
