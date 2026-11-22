// One short email's words (/admin/emails/wednesday): subject, opening and closing, with the
// fixed live parts shown locked. Saved as a `documents` row (kind `email`, slug = the email);
// the emails use the published copy. The preview is built with real rota data for a chosen
// person, exactly as /admin/emails does; nothing is sent from here. Layout guards do not
// cover form actions, so every action checks 'emails.edit' again.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import {
	EMAIL_FIXED,
	EMAIL_LABELS,
	EMAIL_TEMPLATE_KIND,
	EMAIL_TOKENS,
	EMAIL_WHEN,
	checkEmailCopy,
	isEmailKind,
	readEmailCopy,
	type EmailCopy,
	type EmailKind
} from '#lib/email-templates.js';
import { todayIso } from '#lib/server/db.js';
import {
	createDocument,
	DOC_LIMITS,
	DOC_PROBLEM_WORDS,
	getBySlug,
	listRevisions,
	publish,
	restore,
	saveDraft
} from '#lib/server/documents.js';
import { loadEmailPreview } from '#lib/server/email-preview-data.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

function kindOr404(raw: string): EmailKind {
	if (!isEmailKind(raw)) error(404, 'There is no email with that name.');
	return raw;
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

function readCopy(f: FormData): EmailCopy {
	return {
		subject: text(f, 'subject').replace(/\s+/g, ' ').trim(),
		intro: text(f, 'intro').replace(/\r\n?/g, '\n'),
		closing: text(f, 'closing').replace(/\r\n?/g, '\n')
	};
}

export const load: PageServerLoad = async ({ params, locals, url, depends }) => {
	requireCan(locals, 'emails.edit', url);
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const kind = kindOr404(params.kind);
	const doc = await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, kind);
	const copy = readEmailCopy(kind, doc?.meta);
	const preview = await loadEmailPreview(env.DB, env, {
		viewerRota: locals.rota,
		person: url.searchParams.get('person'),
		kind,
		today: todayIso(),
		url,
		copy
	});
	return {
		kind,
		label: EMAIL_LABELS[kind],
		when: EMAIL_WHEN[kind],
		fixed: EMAIL_FIXED[kind],
		tokens: EMAIL_TOKENS[kind],
		copy,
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
			: [],
		preview
	};
};

export const actions: Actions = {
	/** The preview with the words on screen (not saved). Sends nothing. */
	preview: async ({ params, request, locals, url }) => {
		requireCan(locals, 'emails.edit', url);
		requireCan(locals, 'rota.read', url);
		const kind = kindOr404(params.kind);
		const f = await request.formData();
		const copy = readCopy(f);
		const bad = checkEmailCopy(kind, copy);
		const p = await loadEmailPreview(env.DB, env, {
			viewerRota: locals.rota,
			person: text(f, 'person') || null,
			kind,
			today: todayIso(),
			url,
			copy: bad ? undefined : copy
		});
		return { previewOnly: true, problem: bad, preview: p.preview, noEmail: p.noEmail };
	},

	/** Save the words; with publish=1, make them what the emails use straight after. */
	save: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.edit', url);
		const kind = kindOr404(params.kind);
		const f = await request.formData();
		const values = {
			...readCopy(f),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		const goLive = text(f, 'publish') === '1';
		const bad = checkEmailCopy(kind, values);
		if (bad) return fail(400, { ...bad, values });
		if (!values.note)
			return fail(400, { message: 'Say in a few words what you changed.', field: 'note', values });

		let doc = await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, kind);
		let base = text(f, 'baseUpdatedAt');
		if (!doc) {
			const made = await createDocument(
				env.DB,
				{ kind: EMAIL_TEMPLATE_KIND, slug: kind, title: EMAIL_LABELS[kind], body: '', meta: {} },
				rota
			);
			if (!made.ok) return fail(400, { message: DOC_PROBLEM_WORDS[made.problem], values });
			doc = made.doc;
			base = doc.updatedAt;
		}
		const r = await saveDraft(
			env.DB,
			doc.id,
			{
				title: EMAIL_LABELS[kind],
				body: '',
				meta: { subject: values.subject, intro: values.intro, closing: values.closing },
				note: values.note,
				expectedUpdatedAt: base || undefined
			},
			rota
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message: `${doc.updatedBy || 'Someone'} changed these words while you were writing. Your text is kept below. Copy what you need, then reload.`,
					values
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		if (goLive) {
			const p = await publish(env.DB, r.doc.id, rota, values.note);
			if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], values });
			return { message: 'Published. The email uses these words now.', updatedAt: p.doc.updatedAt };
		}
		return {
			message: 'Saved as a draft. The email keeps the published words until you publish.',
			updatedAt: r.doc.updatedAt
		};
	},

	publish: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.edit', url);
		const kind = kindOr404(params.kind);
		const doc = await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, kind);
		if (!doc) return fail(404, { message: 'Save the words first.' });
		const p = await publish(env.DB, doc.id, rota);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
		return { message: 'Published. The email uses these words now.', updatedAt: p.doc.updatedAt };
	},

	restore: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.edit', url);
		const kind = kindOr404(params.kind);
		const doc = await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, kind);
		if (!doc) return fail(404, { message: 'There is nothing to bring back yet.' });
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restore(env.DB, doc.id, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'Those words are back as a draft. Publish them when they look right.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	}
};
