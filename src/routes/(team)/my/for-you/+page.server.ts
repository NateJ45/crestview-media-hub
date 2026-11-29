// For you, the inbox: everything the bell has, with filters, read state and the item picked by
// ?item=<id> (the canonical deep link, noticeLink). Loading it marks nothing: opening an item
// or "Mark all read" does. In-app only: nothing is emailed. The viewer is always the signed-in
// one (locals), never a form field.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { forYou, markAllRead, markRead } from '#lib/server/for-you.js';
import { requireCan } from '#lib/server/guards.js';
import { answerMeeting, meetingsFor, personalReader, rsvpsFor } from '#lib/server/meetings.js';
import { noticeViewer } from '#lib/server/notice-viewer.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	depends('hub:notices');
	requireCan(locals, 'notices.read', url);
	const v = noticeViewer(locals);
	const [list, reader, answers] = await Promise.all([
		forYou(env.DB, v),
		personalReader(env.DB, v.rota, v.roles, v.today),
		rsvpsFor(env.DB, v.key)
	]);
	const coming = (await meetingsFor(env.DB, reader, v.today)).slice(0, 4).map((m) => ({
		slug: m.slug,
		title: m.title,
		date: m.date,
		start: m.start,
		end: m.end,
		place: m.place,
		answer: answers.get(m.slug) ?? null
	}));
	return { ...list, coming };
};

export const actions: Actions = {
	// Mark one or more of your own items read (opening it).
	read: async ({ locals, request, url }) => {
		requireCan(locals, 'notices.read', url);
		const v = noticeViewer(locals);
		const items = (await request.formData()).getAll('item').map(String);
		await markRead(env.DB, v.key, items, v.now);
		return { read: true };
	},
	readAll: async ({ locals, url }) => {
		requireCan(locals, 'notices.read', url);
		await markAllRead(env.DB, noticeViewer(locals));
		return { message: 'All marked read.' };
	},
	// "I'll be there" / "Can't" for a meeting: D1 only.
	rsvp: async ({ locals, request, url }) => {
		requireCan(locals, 'notices.read', url);
		const v = noticeViewer(locals);
		const f = await request.formData();
		const r = await answerMeeting(
			env.DB,
			v,
			String(f.get('meeting') ?? ''),
			String(f.get('answer') ?? ''),
			v.today
		);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	}
};
