// One room's actions (docs/REFERENCE.md "Team chat"). The page has no server load on purpose: what
// it shows comes with the messages from the JSON door (/my/chat/api?room=...&info=1, built by
// server/chat-room-page.ts) through +page.ts, so switching rooms waits on no request when the
// tab has seen the room before ("Instant room switching"). Access is `accessForRoom` at that door
// and again in every action here: the same plain 404 for a room that does not exist and one this
// person may not open.
//
// "I can do this" on a crew room's cover line is the existing D1 offer (`offerSlot`,
// slot-offers.ts): the service and the job are re-derived from the room here, never taken from
// the form, and a leader still puts the person in through `fillOpenSlot`. Nothing is emailed or
// pushed.
import { error, fail, redirect } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { serviceJobs } from '#lib/chat-crew.js';
import {
	accessForRoom,
	leaveDm,
	notifyChat,
	renameDm,
	renameRoom,
	setRoomTopic,
	viewerOf
} from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { offerSlot } from '#lib/server/slot-offers.js';
import type { Actions } from './$types';

export const actions: Actions = {
	// Room settings: topic (team, custom, Leaders) and name (custom), for those who may manage it.
	topic: async ({ locals, params, request, url }) => {
		requireCan(locals, 'chat.read', url);
		const r = await setRoomTopic(
			env.DB,
			viewerOf(locals),
			params.room,
			(await request.formData()).get('topic')
		);
		if (!r.ok) return fail(400, { message: r.message });
		waitUntil(notifyChat(env, r.id, r.rev ?? 0));
		return { message: 'Topic saved.' };
	},
	rename: async ({ locals, params, request, url }) => {
		requireCan(locals, 'chat.read', url);
		const v = viewerOf(locals);
		const name = (await request.formData()).get('name');
		const r = params.room.startsWith('dm:')
			? await renameDm(env.DB, v, params.room, name)
			: await renameRoom(env.DB, v, params.room, name);
		if (!r.ok) return fail(400, { message: r.message });
		waitUntil(notifyChat(env, r.id, r.rev ?? 0));
		return { message: 'Name saved.' };
	},
	// Leave a direct message: it leaves your list; the words stay for the others.
	leave: async ({ locals, params, url }) => {
		requireCan(locals, 'chat.read', url);
		const r = await leaveDm(env.DB, viewerOf(locals), params.room);
		if (!r.ok) error(404, 'Not found');
		waitUntil(notifyChat(env, r.roomId, r.rev));
		redirect(303, '/my/chat/dm');
	},
	// "I can do this" from a crew room's cover line: the same D1 offer as on My Sundays.
	offer: async ({ locals, params, request, url }) => {
		requireCan(locals, 'chat.read', url);
		const a = await accessForRoom(env.DB, viewerOf(locals), params.room);
		if (!a.ok || !a.crew || !locals.rota) error(404, 'Not found');
		const slot = String((await request.formData()).get('slot') ?? '');
		if (a.crew.phase !== 'open' || !(serviceJobs(a.crew.service) as string[]).includes(slot))
			return fail(409, { slot, message: 'That job is not one you can offer for any more.' });
		const r = await offerSlot(
			env.DB,
			locals.rota,
			{ serviceId: a.crew.serviceId, slot },
			todayIso()
		);
		return r.ok ? { slot, message: r.message } : fail(409, { slot, message: r.message });
	}
};
