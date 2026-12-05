// The old "Rooms and shelf" page (docs/REFERENCE.md "Team chat"): Chat settings has its parts since build A1,
// so a visit goes to Settings, Rooms. The actions stay here because the rail's "New room" and a
// room's Archive post to this address; they are the shared ones in server/chat-manage.ts.
import { redirect } from '@sveltejs/kit';
import { manageActions } from '#lib/server/chat-manage.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ request }) => {
	redirect(request.method === 'GET' ? 308 : 303, '/my/chat/settings/rooms');
};

export const actions: Actions = manageActions;
