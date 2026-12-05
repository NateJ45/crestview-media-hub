// Chat rooms and the shelf, shared by Chat settings (Rooms, Emoji, GIF shelf, Moderation; build A1)
// and the old /my/chat/manage address, which still takes the posts the rail's "New room" and a
// room's Archive send. Make or archive a custom room (`chat.rooms.manage`: leaders anywhere, a team
// lead in their own team), order rooms, add or archive team emoji and shelf GIFs and show a hidden
// message again (`chat.moderate`, leaders). Every action re-checks in server/chat.ts; nothing
// trusts the page. Uploads go through the media rules there: type sniffed from the bytes, size
// limits, location stripped, R2 under chat/.
import { fail, type Actions } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { roomLabel } from '#lib/chat.js';
import {
	accessForRoom,
	addEmoji,
	addGif,
	archiveRoom,
	archiveShelfItem,
	createRoom,
	listRooms,
	moveRoom,
	notifyChat,
	setHidden,
	shelfForManage,
	viewerOf
} from './chat.js';

export const mayManageChat = (locals: App.Locals) =>
	can(locals.roles, 'chat.rooms.manage') || can(locals.roles, 'chat.moderate');

/** The rooms this person may manage (custom rooms in rail order) and, for leaders, the shelf. */
export async function manageData(locals: App.Locals) {
	const viewer = viewerOf(locals);
	const list = await listRooms(env.DB, viewer);
	if (!list) return null;
	const custom = [];
	for (const r of list.rooms.filter((x) => x.kind === 'custom')) {
		const a = await accessForRoom(env.DB, viewer, r.id);
		if (a.ok && a.pin)
			custom.push({ id: r.id, label: roomLabel(a), team: a.team, topic: a.topic ?? '' });
	}
	return {
		mayCreate: list.mayCreate,
		custom,
		moderate: can(locals.roles, 'chat.moderate'),
		manageShelf: can(locals.roles, 'chat.moderate') ? await shelfForManage(env.DB) : null
	};
}

async function file(form: FormData): Promise<Uint8Array | null> {
	const f = form.get('file');
	if (!(f instanceof File) || !f.size) return null;
	return new Uint8Array(await f.arrayBuffer());
}

export const manageActions = {
	room: async ({ locals, request }) => {
		const f = await request.formData();
		const r = await createRoom(env.DB, viewerOf(locals), {
			team: f.get('team'),
			title: f.get('title')
		});
		if (!r.ok)
			return fail(400, { form: 'room', problem: r.message, title: String(f.get('title') ?? '') });
		return { form: 'room', done: 'Room made.', id: r.id };
	},
	archiveRoom: async ({ locals, request }) => {
		const f = await request.formData();
		const ok = await archiveRoom(env.DB, viewerOf(locals), String(f.get('room') ?? ''));
		if (!ok) return fail(400, { form: 'rooms', problem: 'That room could not be archived.' });
		return { form: 'rooms', done: 'Room archived. Its messages stay for leaders.' };
	},
	emoji: async ({ locals, request }) => {
		const f = await request.formData();
		const bytes = await file(f);
		if (!bytes) return fail(400, { form: 'emoji', problem: 'Choose a picture.' });
		const r = await addEmoji(env.DB, env.MEDIA, viewerOf(locals), {
			code: f.get('code'),
			label: f.get('label'),
			bytes
		});
		if (!r.ok) return fail(400, { form: 'emoji', problem: r.message });
		return { form: 'emoji', done: 'Team emoji added.' };
	},
	gif: async ({ locals, request }) => {
		const f = await request.formData();
		const bytes = await file(f);
		if (!bytes) return fail(400, { form: 'gif', problem: 'Choose a GIF.' });
		const r = await addGif(env.DB, env.MEDIA, viewerOf(locals), { title: f.get('title'), bytes });
		if (!r.ok) return fail(400, { form: 'gif', problem: r.message });
		return { form: 'gif', done: 'GIF added to the shelf.' };
	},
	archiveShelf: async ({ locals, request }) => {
		const f = await request.formData();
		const ok = await archiveShelfItem(env.DB, viewerOf(locals), f.get('id'));
		if (!ok) return fail(400, { form: 'shelf', problem: 'That could not be archived.' });
		return { form: 'shelf', done: 'Taken off the shelf.' };
	},
	// Build A1: a room one place up or down in the rail (`moveRoom` re-checks who may).
	moveRoom: async ({ locals, request, url }) => {
		const f = await request.formData();
		const dir = url.searchParams.get('dir') === 'down' ? 'down' : 'up';
		const ok = await moveRoom(env.DB, viewerOf(locals), f.get('room'), dir);
		if (!ok) return fail(400, { form: 'order', problem: 'That room could not be moved.' });
		return { form: 'order', done: 'Order saved.' };
	},
	// Build A1, Moderation: Show again (`chat.moderate`; layout loads do not guard actions).
	unhide: async ({ locals, request }) => {
		if (!can(locals.roles, 'chat.moderate')) return fail(404, { form: 'hidden' });
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0)
			return fail(400, { form: 'hidden', problem: 'That message was not found.' });
		const r = await setHidden(env.DB, viewerOf(locals), id, false);
		if (!r.ok)
			return fail(409, {
				form: 'hidden',
				problem: 'That message is already showing, or has gone.'
			});
		waitUntil(notifyChat(env, r.roomId, r.rev));
		return { form: 'hidden', done: 'Showing again. The room sees it as before.' };
	}
} satisfies Actions;
