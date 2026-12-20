// Direct messages home (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): your conversations (the list is
// the layout's `dms`; New message reads GET /my/chat/dm/people). A 404
// while chatDirect is off and for anyone under 18 (the layout's `dms` is null for them).
// `open` starts or reopens a conversation: the ids are resolved on the server among the people
// chat may draw, and `openDm` checks every one again (adults only, chat open to them).
import { error, fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { MAX_DM_PEOPLE } from '#lib/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { listRooms, openDm, viewerOf } from '#lib/server/chat.js';
import { chatPeople, resolvePid } from '#lib/server/chat-people.js';
import type { Actions, PageServerLoad } from './$types';

const salt = () => env.BETTER_AUTH_SECRET ?? '';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'chat.post', url);
	// The same list the Chat layout reads, never `await parent()` (it runs the whole frame again).
	const list = await listRooms(env.DB, viewerOf(locals));
	if (!list) error(404, 'Not found');
	if (!list.dms) error(404, 'Not found');
	return {};
};

export const actions: Actions = {
	open: async ({ locals, url, request }) => {
		requireCan(locals, 'chat.post', url);
		const viewer = viewerOf(locals);
		const f = await request.formData();
		const pids = f.getAll('person').map(String).slice(0, MAX_DM_PEOPLE);
		const people = await chatPeople(env.DB, viewer, salt());
		const names = pids.map((p) => resolvePid(people, p));
		if (!names.length || names.some((n) => !n))
			return fail(400, { message: 'Pick one or more people from the list.' });
		const r = await openDm(env.DB, viewer, names as string[], env.ADMIN_EMAILS);
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, `/my/chat/r/${encodeURIComponent(r.id)}`);
	}
};
