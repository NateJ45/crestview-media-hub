// The privacy page editor (/admin/content/privacy). Anyone with pages.edit writes the working
// copy; only privacy.publish (admins) makes it public, takes it down or brings it back, because
// /privacy speaks for the church. Layout guards do not cover form actions, so the load and every
// action check again. Nothing is deleted: taking it down archives the document and its history.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import {
	DEFAULT_PRIVACY,
	PRIVACY_BODY_MAX,
	PRIVACY_TITLE_MAX,
	validatePrivacy
} from '#lib/privacy.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS, listRevisions } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import {
	bringPrivacyBack,
	getPrivacyDoc,
	livePrivacy,
	privacyOfDoc,
	publishPrivacy,
	restorePrivacy,
	savePrivacy,
	takePrivacyDown
} from '#lib/server/privacy.js';
import type { Actions, PageServerLoad } from './$types';

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	const doc = await getPrivacyDoc(env.DB);
	const live = await livePrivacy(env.DB);
	return {
		limits: { title: PRIVACY_TITLE_MAX, body: PRIVACY_BODY_MAX },
		words: privacyOfDoc(doc),
		builtIn: DEFAULT_PRIVACY,
		/** What visitors read now, or null: /privacy is a 404 and the links are hidden. */
		live: live ? { title: live.title, body: live.body } : null,
		canPublish: can(locals.roles, 'privacy.publish'),
		doc: doc
			? {
					status: doc.status,
					hasChanges: doc.hasChanges,
					updatedAt: doc.updatedAt,
					updatedBy: doc.updatedBy,
					published: doc.published ? { at: doc.published.at, by: doc.published.by } : null
				}
			: null,
		revisions: doc
			? (await listRevisions(env.DB, doc.id)).slice(0, 30).map((r) => ({
					id: r.id,
					action: r.action,
					note: r.note,
					editedBy: r.editedBy,
					editedAt: r.editedAt
				}))
			: []
	};
};

const PUBLISHED =
	'Published. The privacy page is public, and the footer and sign-in page link to it.';

export const actions: Actions = {
	/** Save the working copy; with publish=1 (and privacy.publish), make it public straight after. */
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'pages.edit', url);
		const f = await request.formData();
		const values = {
			title: text(f, 'title'),
			body: text(f, 'body'),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		const goLive = text(f, 'publish') === '1';
		if (goLive) requireCan(locals, 'privacy.publish', url);
		const checked = validatePrivacy(values);
		if (!checked.ok)
			return fail(400, {
				message: 'Some of this needs another look. The problems are beside the fields.',
				problems: checked.problems,
				values
			});
		if (!values.note)
			return fail(400, {
				message: 'Say in a few words what you changed.',
				problems: [{ field: 'note', message: 'Say in a few words what you changed.' }],
				values
			});
		const before = await getPrivacyDoc(env.DB);
		const r = await savePrivacy(
			env.DB,
			checked.words,
			values.note,
			rota,
			text(f, 'baseUpdatedAt') || undefined
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message: `${before?.updatedBy || 'Someone'} changed this while you were writing. Your words are kept below. Copy what you need, then reload.`,
					values
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		if (goLive) {
			const p = await publishPrivacy(env.DB, rota, values.note);
			if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], values });
			return { message: PUBLISHED, updatedAt: p.doc.updatedAt };
		}
		return {
			message: 'Saved as a draft. Visitors do not see it until an admin publishes it.',
			updatedAt: r.doc.updatedAt
		};
	},

	/** Make the saved working copy public. */
	publish: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'privacy.publish', url);
		const p = await publishPrivacy(env.DB, rota);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
		return { message: PUBLISHED, updatedAt: p.doc.updatedAt };
	},

	/** Copy an old version into the working copy (public only once published). */
	restore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'pages.edit', url);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restorePrivacy(env.DB, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back as a draft. Publish it when it looks right.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Take the page down: /privacy is a 404 again and the links go. Every version is kept. */
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'privacy.publish', url);
		const r = await takePrivacyDown(env.DB, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'The privacy page is down. Visitors no longer see it.',
			updatedAt: r.doc.updatedAt
		};
	},

	/** Bring it back as it was: public again if it had been published. */
	unarchive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'privacy.publish', url);
		const r = await bringPrivacyBack(env.DB, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The privacy page is back.', updatedAt: r.doc.updatedAt };
	}
};
