// Chat rooms and the shelf (docs/REFERENCE.md "Team chat"): make or archive a custom room (`chat.rooms.manage`:
// leaders anywhere, a team lead in their own team), and add or archive team emoji and shelf GIFs
// (`chat.moderate`, leaders). Every action re-checks in server/chat.ts; nothing trusts the page.
// Uploads go through the media rules there: type sniffed from the bytes, size limits, location
// stripped, R2 under chat/.
import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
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
	shelfForManage,
	viewerOf
} from '#lib/server/chat.js';
import type { Actions, PageServerLoad } from './$types';

const may = (locals: App.Locals) =>
	can(locals.roles, 'chat.rooms.manage') || can(locals.roles, 'chat.moderate');

export const load: PageServerLoad = async ({ locals }) => {
	if (!may(locals)) error(404, 'Not found');
	const viewer = viewerOf(locals);
	const list = await listRooms(env.DB, viewer);
	if (!list) error(404, 'Not found');
	const custom = [];
	for (const r of list.rooms.filter((x) => x.kind === 'custom')) {
		const a = await accessForRoom(env.DB, viewer, r.id);
		if (a.ok && a.pin) custom.push({ id: r.id, label: roomLabel(a), team: a.team });
	}
	return {
		mayCreate: list.mayCreate,
		custom,
		moderate: can(locals.roles, 'chat.moderate'),
		manageShelf: can(locals.roles, 'chat.moderate') ? await shelfForManage(env.DB) : null
	};
};

async function file(form: FormData): Promise<Uint8Array | null> {
	const f = form.get('file');
	if (!(f instanceof File) || !f.size) return null;
	return new Uint8Array(await f.arrayBuffer());
}

export const actions: Actions = {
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
	}
};
