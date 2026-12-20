// For you, the inbox: everything the bell has, with filters, read state and the item picked by
// ?item=<id> (the canonical deep link, noticeLink). Loading it marks nothing: opening an item
// or "Mark all read" does. In-app only: nothing is emailed. The viewer is always the signed-in
// one (locals), never a form field.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { mergeComing, teamSundays, type ComingItem } from '#lib/coming-up.js';
import { can } from '#lib/capabilities.js';
import { timeRange } from '#lib/meetings.js';
import { timeWords } from '#lib/shoots.js';
import { JOBS } from '#lib/team.js';
import { sundaysFor } from '#lib/server/db.js';
import { myUpcomingShoots } from '#lib/server/shoots.js';
import { myBandSeats, SUNDAY_HREF } from '#lib/server/band-sundays.js';
import { forYou, markAllRead, markRead } from '#lib/server/for-you.js';
import { streamed } from '#lib/server/stream.js';
import { requireCan } from '#lib/server/guards.js';
import { answerMeeting, meetingsFor, personalReader, rsvpsFor } from '#lib/server/meetings.js';
import { noticeViewer } from '#lib/server/notice-viewer.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	depends('hub:notices');
	requireCan(locals, 'notices.read', url);
	const v = await noticeViewer(locals);
	// "Coming up" is the side card: it streams (docs/PERFORMANCE.md "Streaming, 2026-12-04"), so the
	// inbox list draws without waiting for the meetings, Sundays and shoots chain behind it.
	const coming = streamed<ComingItem[] | null>(() => comingUp(v), null);
	const list = await forYou(env.DB, v);
	return { ...list, coming, today: v.today };
};

async function comingUp(v: Awaited<ReturnType<typeof noticeViewer>>): Promise<ComingItem[]> {
	// Sundays and shoots do not need the meetings, so all three chains start together.
	const sundaysP =
		v.rota && can(v.roles, 'team.enter') ? sundaysFor(env.DB, v.rota, v.today, 8) : [];
	const shootsP =
		v.rota && can(v.roles, 'shoots.read') ? myUpcomingShoots(env.DB, v.rota, v.today) : [];
	const bandP = myBandSeats(v);
	for (const p of [sundaysP, shootsP, bandP]) Promise.resolve(p).catch(() => {});
	const [reader, answers] = await Promise.all([
		personalReader(env.DB, v.rota, v.roles, v.today),
		rsvpsFor(env.DB, v.key)
	]);
	const meetings = await meetingsFor(env.DB, reader, v.today);
	const items: ComingItem[] = meetings.map((m) => ({
		kind: 'meeting',
		key: `meeting:${m.slug}`,
		slug: m.slug,
		title: m.title,
		date: m.date,
		meta: [timeRange(m), m.place].filter(Boolean).join(', '),
		answer: answers.get(m.slug) ?? null
	}));
	// Your own Sundays and shoots join them, so the list reads as one week-by-week agenda: one
	// row per team per Sunday, AV, Creative and band side by side (flow audit package 5).
	// Only people with Sundays: a guest's typed name must never borrow a Roster person's rota.
	const rota =
		v.rota && can(v.roles, 'team.enter')
			? (await sundaysP)
					.filter((r) => r.jobs.length && !r.away)
					.map((r) => ({
						date: r.service.date,
						jobs: r.jobs.map((slot) => ({ slot, role: JOBS[slot].role }))
					}))
			: [];
	items.push(
		...teamSundays(rota, await bandP, SUNDAY_HREF).map((r) => ({
			...r,
			toAnswer: r.team === 'worship' && r.toAnswer
		}))
	);
	if (v.rota && can(v.roles, 'shoots.read')) {
		for (const sh of await shootsP)
			items.push({
				kind: 'shoot',
				key: `shoot:${sh.id}`,
				date: sh.date,
				title: sh.title,
				meta: [timeWords(sh), sh.place].filter(Boolean).join(', '),
				href: `/my/shoots?open=${encodeURIComponent(sh.id)}`
			});
	}
	return mergeComing(items);
}

export const actions: Actions = {
	// Mark one or more of your own items read (opening it).
	read: async ({ locals, request, url }) => {
		requireCan(locals, 'notices.read', url);
		const v = await noticeViewer(locals);
		const items = (await request.formData()).getAll('item').map(String);
		await markRead(env.DB, v.key, items, v.now);
		return { read: true };
	},
	readAll: async ({ locals, url }) => {
		requireCan(locals, 'notices.read', url);
		await markAllRead(env.DB, await noticeViewer(locals));
		return { message: 'All marked read.' };
	},
	// "I'll be there" / "Can't" for a meeting: D1 only.
	rsvp: async ({ locals, request, url }) => {
		requireCan(locals, 'notices.read', url);
		const v = await noticeViewer(locals);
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
