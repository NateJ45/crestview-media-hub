// Direct messages home (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): your conversations (the list is
// the layout's `dms`; New message reads GET /my/chat/dm/people). A 404
// while chatDirect is off and for anyone under 18 (the layout's `dms` is null for them).
// `open` starts or reopens a conversation: the ids are resolved on the server among the people
// chat may draw, and `openDm` checks every one again (adults only, chat open to them).
// `lead` is the note under a "Who can" line (docs/DESIGN.md "Who can") from somebody who leads a team
// themself: it opens, or opens again, the conversation with that team's leaders and posts there.
import { error, fail, redirect } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { BODY_WORDS, MAX_DM_PEOPLE, POST_WORDS } from '#lib/chat.js';
import { roomHref } from '#lib/chat-ui.js';
import { requireCan } from '#lib/server/guards.js';
import {
	accessForRoom,
	listRooms,
	notifyChat,
	openDm,
	postMessage,
	postRefusalWords,
	viewerOf
} from '#lib/server/chat.js';
import { chatPeople, resolvePid } from '#lib/server/chat-people.js';
import { leadersToWrite } from '#lib/server/who-leads.js';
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
	},
	lead: async ({ locals, url, request }) => {
		requireCan(locals, 'chat.post', url);
		const viewer = viewerOf(locals);
		const f = await request.formData();
		const body = String(f.get('body') ?? '');
		if (!body.trim()) return fail(400, { message: BODY_WORDS.empty });
		const team = String(f.get('team') ?? '');
		const names = await leadersToWrite(env.DB, viewer, team, env.ADMIN_EMAILS);
		if (!names.length)
			return fail(400, { message: 'Chat cannot reach them. Their card on People may help.' });
		const r = await openDm(env.DB, viewer, names, env.ADMIN_EMAILS, new Date(), { reuse: true });
		if (!r.ok) return fail(400, { message: r.message });
		const a = await accessForRoom(env.DB, viewer, r.id);
		if (!a.ok) return fail(404, { message: POST_WORDS.gone });
		const sent = await postMessage(env.DB, viewer, a, body, new Date(), {
			adminEmails: env.ADMIN_EMAILS
		});
		if (!sent.ok) {
			const message = sent.reason === 'picture' ? POST_WORDS.gone : postRefusalWords(sent);
			return fail(400, { message });
		}
		waitUntil(notifyChat(env, r.id, sent.rev));
		redirect(303, roomHref(r.id));
	}
};
