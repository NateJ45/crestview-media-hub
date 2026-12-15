// Team news: every announcement, newest change first, with its state; "Write one" starts a
// draft and opens its editor. Archived ones are listed apart and can be brought back.
// Layout guards do not cover form actions, so the action checks the capability again.
// 'news.write' is the way in; someone without the wider 'news.edit' (the worship leader, the
// Creative lead) sees and starts only items for their own team (newsAudiencesFor).
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import {
	ANNOUNCEMENT_KIND,
	audienceWords,
	isPinned,
	readAnnouncementMeta,
	type Audience
} from '#lib/announcements.js';
import { createAnnouncement } from '#lib/server/announcements.js';
import { todayIso } from '#lib/server/db.js';
import { DOC_PROBLEM_WORDS, listDocuments } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { canEditNewsFor, newsAudiencesFor, startAudienceFor } from '#lib/worship-access.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'news.write', url);
	const today = todayIso();
	const all = await listDocuments(env.DB, ANNOUNCEMENT_KIND, { includeArchived: true });
	// A team lead opens an item only when its working and live copies are both for their own team.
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
		/** False for a leader with no team to write for (a team whose features carry no news). */
		canStart: newsAudiencesFor(locals.roles)?.length !== 0,
		items: items.filter((i) => i.state !== 'archived'),
		archived: items.filter((i) => i.state === 'archived')
	};
};

export const actions: Actions = {
	start: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'news.write', url);
		// No audience of their own: never a draft for everyone.
		if (newsAudiencesFor(locals.roles)?.length === 0)
			return fail(403, { message: 'Your team cannot have news of its own yet.', title: '' });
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
			startAudienceFor(locals.roles) as Audience
		);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], title });
		redirect(303, `/admin/news/${r.doc.slug}`);
	}
};
