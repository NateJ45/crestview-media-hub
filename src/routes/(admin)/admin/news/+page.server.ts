// Team news: every announcement, newest change first, with its state; "Write one" starts a
// draft and opens its editor. Archived ones are listed apart and can be brought back.
// Layout guards do not cover form actions, so the action checks the capability again.
// 'worship.news' is the way in; someone without the wider 'news.edit' (the worship leader)
// sees and starts only items for the Worship team.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import {
	ANNOUNCEMENT_KIND,
	audienceWords,
	isPinned,
	readAnnouncementMeta
} from '#lib/announcements.js';
import { createAnnouncement } from '#lib/server/announcements.js';
import { todayIso } from '#lib/server/db.js';
import { DOC_PROBLEM_WORDS, listDocuments } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { canEditNewsFor, newsLimitedToWorship, WORSHIP_AUDIENCE } from '#lib/worship-access.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'worship.news', url);
	const today = todayIso();
	const all = await listDocuments(env.DB, ANNOUNCEMENT_KIND, { includeArchived: true });
	// The worship leader opens an item only when its working and live copies are both for the Worship team.
	const docs = all.filter(
		(d) =>
			canEditNewsFor(locals.roles, readAnnouncementMeta(d.meta).audience) &&
			(!d.published ||
				canEditNewsFor(locals.roles, readAnnouncementMeta(d.published.meta).audience))
	);
	const items = docs.map((d) => {
		const m = readAnnouncementMeta(d.published?.meta ?? d.meta);
		return {
			slug: d.slug,
			title: d.published?.title ?? d.title,
			state:
				d.status === 'archived'
					? ('archived' as const)
					: d.status === 'draft'
						? ('draft' as const)
						: d.hasChanges
							? ('changes' as const)
							: ('live' as const),
			audience: audienceWords(m.audience),
			pinned: d.status === 'published' && isPinned(m, today),
			pinUntil: m.pinUntil,
			editedBy: d.updatedBy,
			editedAt: d.updatedAt,
			publishedAt: d.published?.at ?? null
		};
	});
	return {
		items: items.filter((i) => i.state !== 'archived'),
		archived: items.filter((i) => i.state === 'archived')
	};
};

export const actions: Actions = {
	start: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'worship.news', url);
		const title = String((await request.formData()).get('title') ?? '')
			.replace(/\s+/g, ' ')
			.trim();
		if (!title) return fail(400, { message: 'Give it a short title first.', title });
		if (title.length > 120)
			return fail(400, { message: 'Keep the title under 120 letters.', title });
		const r = await createAnnouncement(
			env.DB,
			title,
			rota,
			new Date(),
			newsLimitedToWorship(locals.roles) ? WORSHIP_AUDIENCE : 'all'
		);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], title });
		redirect(303, `/admin/news/${r.doc.slug}`);
	}
};
