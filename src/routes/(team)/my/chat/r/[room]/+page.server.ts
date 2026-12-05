// One room (docs/REFERENCE.md "Team chat"). Access is `accessForRoom` again here (the layout's list is not
// trusted): the same plain 404 for a room that does not exist and one this person may not open.
// Messages themselves come from the JSON door (/my/chat/api) so the socket nudge can refresh them.
//
// A Sunday crew room (step 3) also gets its ticket (service, date, time, room, phase) and its
// cover lines, both worked out from the rota mirror on this read; nothing is written by a load.
// "I can do this" on a line is the existing D1 offer (`offerSlot`, slot-offers.ts): the service
// and the job are re-derived from the room here, never taken from the form, and a leader still
// puts the person in through `fillOpenSlot`. Nothing is emailed or pushed.
import { error, fail, redirect } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { mayManageRoom, roomLabel, seenByWords, welcomePrompts } from '#lib/chat.js';
import { crewTicket, serviceJobs, sundayStatus } from '#lib/chat-crew.js';
import { serviceState } from '#lib/service-day.js';
import {
	accessForRoom,
	chatPrefsOf,
	draftFor,
	roomPrefsFor,
	leaveDm,
	mayPostPictures,
	notifyChat,
	renameDm,
	renameRoom,
	setRoomTopic,
	viewerOf
} from '#lib/server/chat.js';
import { chatPeople } from '#lib/server/chat-people.js';
import { requireCan } from '#lib/server/guards.js';
import { crewCoverLines } from '#lib/server/chat-crew.js';
import { todayIso } from '#lib/server/db.js';
import { boothNow } from '#lib/server/booth.js';
import { offerSlot, openJobsFor } from '#lib/server/slot-offers.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, depends, url }) => {
	requireCan(locals, 'chat.read', url);
	depends('chat:crew');
	const viewer = viewerOf(locals);
	const a = await accessForRoom(env.DB, viewer, params.room);
	// An event's room (build C) opens here too; other threads stay inside their subject's page.
	if (!a.ok || (a.kind === 'thread' && !a.roomId.startsWith('thread:event:')))
		error(404, 'Not found');
	const eventTitle = a.roomId.startsWith('thread:event:')
		? ((
				await env.DB.prepare(`SELECT title FROM events WHERE id = ? AND draft = 0`)
					.bind(a.roomId.slice('thread:event:'.length))
					.first<{ title: string }>()
					.catch(() => null)
			)?.title ?? null)
		: null;
	let crewRoom = null;
	if (a.crew) {
		const f = a.crew;
		const live = f.phase === 'open';
		const [lines, open] = await Promise.all([
			crewCoverLines(env.DB, f),
			// Offers only while the room is open, only for jobs the person could take anyway.
			live && locals.rota ? openJobsFor(env.DB, locals.rota, todayIso()) : Promise.resolve([])
		]);
		// The Sunday status line: the phase and the service's own state, both from service-day.ts.
		const state = serviceState(
			new Date(),
			f.date,
			f.time ? [{ name: f.service, time: f.time }] : []
		);
		// The booth stream card: the OBS lamp only, read only, while the room is open and the person
		// sees the booth lamps (booth.status). Never red, nothing pulses; no lamps, no card.
		const stream =
			f.phase === 'open' && can(locals.roles, 'booth.status')
				? ((await boothNow(env.DB).catch(() => null))?.lamps?.find((l) => l.key === 'obs') ?? null)
				: null;
		crewRoom = {
			status: sundayStatus(f.phase, state, f.service),
			stream,
			ticket: crewTicket(f.service, f.date, f.time, f.phase),
			lines: lines.map((l) => {
				const job = open.find((j) => j.serviceId === f.serviceId && j.slot === l.slot);
				const offer: 'can' | 'made' | 'none' | null =
					l.state !== 'open' || !live ? null : job ? (job.offer ? 'made' : 'can') : 'none';
				return {
					...l,
					offer,
					offerId: job?.offer?.id ?? null
				};
			}),
			// Leaders find cover from Today on /admin (the existing GapCover); never from here.
			findCover: live && can(locals.roles, 'rota.edit')
		};
	}
	return {
		room: {
			id: a.roomId,
			kind: a.kind,
			team: a.team,
			label: eventTitle ?? roomLabel(a),
			seenBy: seenByWords(a),
			// Build C: a room that makes itself (category, forum, rules card) and its room rules.
			made: a.made ?? null,
			rules: a.rules ?? null,
			prompts: welcomePrompts(a),
			mayPost: a.mayPost,
			pin: a.pin,
			moderate: a.moderate,
			react: a.react,
			// Step 5: may this person attach pictures (a young person without the team photo
			// consent gets no button, so nothing says who is under 18), and may they move one to
			// the media library (leaders who also upload to it).
			pictures: a.mayPost && (await mayPostPictures(env.DB, viewer)),
			moveToLibrary: a.moderate && can(locals.roles, 'media.upload'),
			// Build A1: the words this person had started here, from any device (D1, chat_drafts).
			draft: a.mayPost ? await draftFor(env.DB, viewer, a) : '',
			// Build B: this person's own notification level and mute for the room (D1), and the default
			// that applies when they have not chosen one, for the bell in the header.
			notify: await (async () => {
				const [prefs, rooms] = await Promise.all([
					chatPrefsOf(env.DB, viewer.key),
					roomPrefsFor(env.DB, viewer)
				]);
				const own = rooms[a.roomId];
				return {
					level: own?.level ?? null,
					muteUntil: own?.muteUntil ?? null,
					defaultLevel: a.kind === 'dm' ? prefs.dmLevel : prefs.roomLevel
				};
			})(),
			// "Ask the leaders": the asker's own thread, or (for leaders) whose ask it is.
			ask: a.ask ?? null,
			// The topic line (team, custom and Leaders rooms), and who may change it or the name.
			topic: a.topic ?? '',
			mayTopic:
				['team', 'custom', 'leaders'].includes(a.kind) && mayManageRoom(locals.roles, a.team),
			mayRename: a.kind === 'custom' && mayManageRoom(locals.roles, a.team),
			// A direct message: the other people as opaque ids and first names (never Roster names).
			dm: a.dm
				? await (async () => {
						const people = await chatPeople(env.DB, viewer, env.BETTER_AUTH_SECRET ?? '');
						return {
							group: a.dm!.group,
							named: a.dm!.named,
							people: a.dm!.others.flatMap((k) => {
								const p = people.get(k);
								return p ? [{ pid: p.pid, name: p.name, first: p.first, face: p.face }] : [];
							})
						};
					})()
				: null
		},
		crewRoom
	};
};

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
