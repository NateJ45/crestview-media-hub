// One announcement's editor (/admin/news/<slug>). Layout guards do not cover form actions,
// so every action checks 'news.write' and the item's audience again (itemFor). Saving changes only the working copy; the team
// sees it once it is published. Archive, never delete: no action here removes an item or a
// revision.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { ANNOUNCEMENT_KIND, audienceChoices, readAnnouncementMeta } from '#lib/announcements.js';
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
import { can } from '#lib/capabilities.js';
import { checkCover, coverChoices } from '#lib/server/news-cover.js';
import { emailedCount, markNewsSent, newsSendOf } from '#lib/server/news-send.js';
import { canEditNewsFor, newsLimitedToTeams } from '#lib/worship-access.js';
import { listPages } from '#lib/server/wiki.js';
import type { Actions, PageServerLoad } from './$types';

async function docOr404(slug: string) {
	const doc = await getBySlug(env.DB, ANNOUNCEMENT_KIND, slug);
	if (!doc) error(404, 'There is no team news item at that address.');
	return doc;
}

/**
 * Opens the item for someone who may change it. 'news.write' is the way in; without the wider
 * 'news.edit' (the worship leader, the Creative lead) the item must be for their own team, both
 * the working copy and the live one, or the answer is 403. Checked again in every action.
 */
async function itemFor(locals: App.Locals, url: URL, slug: string) {
	const who = requireCan(locals, 'news.write', url);
	const doc = await docOr404(slug);
	const ok =
		canEditNewsFor(locals.roles, readAnnouncementMeta(doc.meta).audience) &&
		(!doc.published ||
			canEditNewsFor(locals.roles, readAnnouncementMeta(doc.published.meta).audience));
	if (!ok) error(403, 'You can change news for your own team only.');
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
		// Sent to the team once (email and phones): the editor then shows when, never the box.
		sent: await sentFor(doc.slug),
		today: todayIso(),
		sizes,
		titleLimit: DOC_LIMITS.title,
		audiences: newsLimitedToTeams(locals.roles)
			? audienceChoices().filter((a) => canEditNewsFor(locals.roles, a.value))
			: audienceChoices(),
		doc: {
			status: doc.status,
			title: doc.title,
			body: doc.body,
			audience: meta.audience,
			pinUntil: meta.pinUntil ?? '',
			cover: meta.cover ?? '',
			coverNoPeople: !!meta.coverNoPeople,
			minutes: meta.minutes ?? '',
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
		/** Library pictures to pick a cover from (the Sunday prep list). */
		canUpload: can(locals.roles, 'media.upload'),
		coverChoices: await coverChoices(env.DB, can(locals.roles, 'media.upload')),
		guides: pages.map((p) => ({ id: p.id, slug: p.slug, title: p.title })),
		/** What the team sees, for the "As the team sees it" panel. */
		live: doc.published ? parseWiki(doc.published.body) : null
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

/** The calm facts about a send: when, how many it was for, how many emails have gone. Never who. */
async function sentFor(slug: string) {
	const s = await newsSendOf(env.DB, slug);
	if (!s) return null;
	return {
		at: s.at,
		by: s.by,
		recipients: s.recipients,
		emailed: await emailedCount(env.DB, slug),
		done: s.done
	};
}

/**
 * Sends a LIVE post to the team, once (news-send.ts): the pull emails the people it is for and For
 * you tells phones. Returns the audience size, or null when it had already been sent. The caller
 * has checked the item (itemFor), the same check that publishes.
 */
async function sendToTeam(
	doc: { slug: string; published: { meta: Record<string, unknown> } | null },
	by: string
) {
	const audience = readAnnouncementMeta(doc.published?.meta).audience;
	const meta = await getMeta(env.DB);
	const sizes = await audienceSizes(
		env.DB,
		todayIso(),
		meta?.setup?.coordinators,
		env.ADMIN_EMAILS
	);
	const recipients = sizes[audience] ?? 0;
	return (await markNewsSent(env.DB, { slug: doc.slug, by, recipients })) ? recipients : null;
}

const sendWords = (n: number | null) =>
	n === null ? '' : ` Sending to ${n} ${n === 1 ? 'person' : 'people'}.`;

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
			cover: text(f, 'cover').trim(),
			coverNoPeople: text(f, 'coverNoPeople') === '1',
			minutes: text(f, 'minutes').trim(),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		// The new audience too: a team lead cannot move an item out to everyone or another team.
		if (!canEditNewsFor(locals.roles, values.audience))
			error(403, 'You can change news for your own team only.');
		const goLive = text(f, 'publish') === '1';
		const bad =
			checkAnnouncement(values, todayIso()) ??
			(await checkCover(env.DB, values.cover ?? '', !!values.coverNoPeople));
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
			const n = text(f, 'send') === '1' ? await sendToTeam(p.doc, rota) : null;
			return {
				message: `Published. The team sees this now.${sendWords(n)}`,
				updatedAt: p.doc.updatedAt
			};
		}
		return {
			message: 'Saved as a draft. The team does not see it until you publish.',
			updatedAt: r.doc.updatedAt
		};
	},

	/**
	 * "Send to the team" for a post that is live and was never sent: email and phones, once. The
	 * same check as publishing (itemFor); a second press, or a post already sent, changes nothing.
	 */
	send: async ({ params, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		if (doc.status !== 'published' || !doc.published)
			return fail(400, { message: 'Publish it first, then send it to the team.' });
		const n = await sendToTeam(doc, rota);
		return {
			message: n === null ? 'It was already sent to the team.' : `Sent to the team.${sendWords(n)}`,
			updatedAt: doc.updatedAt
		};
	},

	publish: async ({ params, request, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		if (!doc.body.trim()) return fail(400, { message: 'Write a few words before you publish.' });
		const p = await publish(env.DB, doc.id, rota);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
		const n = text(await request.formData(), 'send') === '1' ? await sendToTeam(p.doc, rota) : null;
		return {
			message: `Published. The team sees this now.${sendWords(n)}`,
			updatedAt: p.doc.updatedAt
		};
	},

	restore: async ({ params, request, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		// An old version may have been for someone else: bringing it back must stay in the audience.
		const old = await getRevision(env.DB, doc.id, id);
		if (old && !canEditNewsFor(locals.roles, readAnnouncementMeta(old.meta).audience))
			error(403, 'You can change news for your own team only.');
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
