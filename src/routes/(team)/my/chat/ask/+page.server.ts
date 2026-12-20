// "Ask the leaders" (team chat step 5, docs/REFERENCE.md "Team chat"): one thread per person, read by them
// and every leader together, never one leader alone. A load never writes: someone with a thread
// already is sent to it; otherwise the page offers the first message, and only its POST makes
// the thread (`openAskRoom`) and posts it. Leaders have no thread of their own here: they read
// every ask from the rail and "Needs you". The Chat layout already 404s while chat is off or
// closed to this person (under-18s while chatMinors is off, like every room).
import { error, fail, redirect } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { BODY_WORDS, POST_WORDS, welcomePrompts } from '#lib/chat.js';
import { roomHref } from '#lib/chat-ui.js';
import { requireCan } from '#lib/server/guards.js';
import {
	accessForRoom,
	findAskRoom,
	listRooms,
	notifyChat,
	openAskRoom,
	postMessage,
	postRefusalWords,
	viewerOf
} from '#lib/server/chat.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'chat.read', url);
	// The same list the Chat layout reads, never `await parent()` (it runs the whole frame again).
	const list = await listRooms(env.DB, viewerOf(locals));
	if (!list) error(404, 'Not found');
	if (!list.mayAsk) redirect(303, '/my/chat');
	const id = await findAskRoom(env.DB, viewerOf(locals));
	if (id) redirect(303, roomHref(id));
	return { prompts: welcomePrompts({ kind: 'ask', team: null }) };
};

export const actions: Actions = {
	start: async ({ locals, request, url }) => {
		requireCan(locals, 'chat.post', url);
		const viewer = viewerOf(locals);
		const body = String((await request.formData()).get('body') ?? '');
		if (!body.trim()) return fail(400, { body, message: BODY_WORDS.empty });
		const id = await openAskRoom(env.DB, viewer);
		if (!id) return fail(404, { body, message: POST_WORDS.gone });
		const a = await accessForRoom(env.DB, viewer, id);
		if (!a.ok) return fail(404, { body, message: POST_WORDS.gone });
		const r = await postMessage(env.DB, viewer, a, body, new Date(), {
			adminEmails: env.ADMIN_EMAILS
		});
		if (!r.ok) {
			const message = r.reason === 'picture' ? POST_WORDS.gone : postRefusalWords(r);
			return fail(400, { body, message });
		}
		waitUntil(notifyChat(env, id, r.rev));
		redirect(303, roomHref(id));
	}
};
