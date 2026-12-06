// Media requests for leaders and church staff. Everyone with `requests.send` sees their own
// requests and can ask for something; people with `requests.manage` also get the board
// (new, accepted, in progress, delivered, not this time). App-owned in D1
// (src/lib/server/media-requests.ts); nothing goes to the Sheet and nobody is emailed.
// Layout guards do not cover form actions: each action checks its capability again.
import {
	archiveAction,
	canManage,
	loadBoardData,
	loadMineData,
	makeEventAction,
	makeShootAction,
	moveAction,
	sendAction,
	updateAction,
	withdrawAction
} from '#lib/server/media-requests-route.js';
import { can } from '#lib/capabilities.js';
import { mayManageEvent } from '#lib/events.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	// Your own asks and the leaders' board start together; each still checks its own capability.
	const [mine, board] = await Promise.all([
		loadMineData(locals, url),
		canManage(locals) ? loadBoardData(locals, url) : null
	]);
	return {
		...mine,
		board,
		canMakeEvent: mayManageEvent(locals.roles, 'av'),
		canMakeShoot: can(locals.roles, 'shoots.manage')
	};
};

export const actions: Actions = {
	send: ({ request, locals, url }) => sendAction(request, locals, url),
	withdraw: ({ request, locals, url }) => withdrawAction(request, locals, url),
	move: ({ request, locals, url }) => moveAction(request, locals, url),
	update: ({ request, locals, url }) => updateAction(request, locals, url),
	makeEvent: ({ request, locals, url }) => makeEventAction(request, locals, url),
	makeShoot: ({ request, locals, url }) => makeShootAction(request, locals, url),
	archive: ({ request, locals, url }) => archiveAction(request, locals, url)
};
