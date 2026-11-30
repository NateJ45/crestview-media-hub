// One announcement's editor (/admin/news/<slug>). Layout guards do not cover form actions,
// so every action checks 'worship.news' and the item's audience again (itemFor). Saving changes only the working copy; the team
// sees it once it is published. Archive, never delete: no action here removes an item or a
// revision.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { ANNOUNCEMENT_KIND, AUDIENCES, readAnnouncementMeta } from '#lib/announcements.js';
import { parseWiki } from '#lib/editor/index.js';
import {
	announcementMeta,
	audienceSizes,
	checkAnnouncement,
	type AnnouncementInput
} from '#lib/server/announcements.js';
import { getMeta, todayIso } from '#lib/server/db.js';
import {
	archive,
	DOC_LIMITS,
	DOC_PROBLEM_WORDS,
	getBySlug,
	getRevision,
	listRevisions,
	publish,
	restore,
	saveDraft,
	unarchive
} from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { canEditNewsFor, newsLimitedToWorship, WORSHIP_AUDIENCE } from '#lib/worship-access.js';
import { listPages } from '#lib/server/wiki.js';
import type { Actions, PageServerLoad } from './$types';

async function docOr404(slug: string) {
	const doc = await getBySlug(env.DB, ANNOUNCEMENT_KIND, slug);
	if (!doc) error(404, 'There is no team news item at that address.');
	return doc;
}

/**
 * Opens the item for someone who may change it. 'worship.news' is the way in; without the wider
 * 'news.edit' (the worship leader) the item must be for the Worship team, both the working copy
 * and the live one, or the answer is 403. Checked again in every action.
 */
async function itemFor(locals: App.Locals, url: URL, slug: string) {
	const who = requireCan(locals, 'worship.news', url);
	const doc = await docOr404(slug);
	const ok =
		canEditNewsFor(locals.roles, readAnnouncementMeta(doc.meta).audience) &&
		(!doc.published ||
			canEditNewsFor(locals.roles, readAnnouncementMeta(doc.published.meta).audience));
	if (!ok) error(403, 'You can change news for the Worship team only.');
	return { ...who, doc };
}

export const load: PageServerLoad = async ({ params, locals, url }) => {
	const [{ doc }, pages, meta0] = await Promise.all([
		itemFor(locals, url, params.slug),
		listPages(env.DB),
		getMeta(env.DB)
	]);
	// How many people each audience reaches: numbers only, from the same rule the News page uses.
	const sizes = await audienceSizes(
		env.DB,
		todayIso(),
		meta0?.setup?.coordinators,
		env.ADMIN_EMAILS
	);
	const meta = readAnnouncementMeta(doc.meta);
	return {
		slug: doc.slug,
		today: todayIso(),
		sizes,
		titleLimit: DOC_LIMITS.title,
		audiences: newsLimitedToWorship(locals.roles)
			? AUDIENCES.filter((a) => a.value === WORSHIP_AUDIENCE)
			: AUDIENCES,
		doc: {
			status: doc.status,
			title: doc.title,
			body: doc.body,
			audience: meta.audience,
			pinUntil: meta.pinUntil ?? '',
			hasChanges: doc.hasChanges,
			updatedAt: doc.updatedAt,
			updatedBy: doc.updatedBy,
			published: doc.published ? { at: doc.published.at, by: doc.published.by } : null
		},
		revisions: (await listRevisions(env.DB, doc.id)).slice(0, 30).map((r) => ({
			id: r.id,
			action: r.action,
			note: r.note,
			editedBy: r.editedBy,
			editedAt: r.editedAt
		})),
		guides: pages.map((p) => ({ id: p.id, slug: p.slug, title: p.title })),
		/** What the team sees, for the "As the team sees it" panel. */
		live: doc.published ? parseWiki(doc.published.body) : null
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	/** Save the working copy; with publish=1, make it live straight after. */
	save: async ({ params, request, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		const f = await request.formData();
		const values: AnnouncementInput & { note: string } = {
			title: text(f, 'title').replace(/\s+/g, ' ').trim(),
			body: text(f, 'body').replace(/\r\n?/g, '\n'),
			audience: text(f, 'audience'),
			pinUntil: text(f, 'pinUntil').trim(),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		// The new audience too: the worship leader cannot move an item out to everyone.
		if (!canEditNewsFor(locals.roles, values.audience))
			error(403, 'You can change news for the Worship team only.');
		const goLive = text(f, 'publish') === '1';
		const bad = checkAnnouncement(values, todayIso());
		if (bad) return fail(400, { ...bad, values });
		if (goLive && !values.body.trim())
			return fail(400, { field: 'body', message: 'Write a few words before you publish.', values });
		if (!values.note)
			return fail(400, { message: 'Say in a few words what you changed.', field: 'note', values });
		const r = await saveDraft(
			env.DB,
			doc.id,
			{
				title: values.title,
				body: values.body,
				meta: announcementMeta(values),
				note: values.note,
				expectedUpdatedAt: text(f, 'baseUpdatedAt') || undefined
			},
			rota
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message: `${doc.updatedBy || 'Someone'} changed this while you were writing. Your text is kept below. Copy what you need, then reload.`,
					values
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		if (goLive) {
			const p = await publish(env.DB, r.doc.id, rota, values.note);
			if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], values });
			return { message: 'Published. The team sees this now.', updatedAt: p.doc.updatedAt };
		}
		return {
			message: 'Saved as a draft. The team does not see it until you publish.',
			updatedAt: r.doc.updatedAt
		};
	},

	publish: async ({ params, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		if (!doc.body.trim()) return fail(400, { message: 'Write a few words before you publish.' });
		const p = await publish(env.DB, doc.id, rota);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
		return { message: 'Published. The team sees this now.', updatedAt: p.doc.updatedAt };
	},

	restore: async ({ params, request, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		// An old version may have been for someone else: bringing it back must stay in the audience.
		const old = await getRevision(env.DB, doc.id, id);
		if (old && !canEditNewsFor(locals.roles, readAnnouncementMeta(old.meta).audience))
			error(403, 'You can change news for the Worship team only.');
		const r = await restore(env.DB, doc.id, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back as a draft. Publish it when it looks right.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Takes it off My Sundays and Team news. Kept, with its history; can be brought back. */
	archive: async ({ params, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		const r = await archive(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'Archived. The team no longer sees it.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	unarchive: async ({ params, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		const r = await unarchive(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'Brought back.', updatedAt: r.doc.updatedAt, restored: true };
	}
};
