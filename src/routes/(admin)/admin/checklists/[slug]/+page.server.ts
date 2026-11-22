// One checklist's editor (/admin/checklists/traditional-sound). Layout guards do not cover
// form actions, so every action checks 'checklists.edit' again. Saving changes only the
// working copy; volunteers see it once it is published. Archive, never delete: no action
// here removes a checklist or a revision.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { CHECKLIST_KIND, readChecklistMeta, slotFromSlug } from '#lib/checklists.js';
import {
	DOC_LIMITS,
	DOC_PROBLEM_WORDS,
	getBySlug,
	listRevisions,
	publish,
	restore
} from '#lib/server/documents.js';
import { createChecklist, saveChecklist } from '#lib/server/checklist-docs.js';
import { listPages } from '#lib/server/wiki.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, url }) => {
	requireCan(locals, 'checklists.edit', url);
	const slot = slotFromSlug(params.slug);
	if (!slot) error(404, 'There is no checklist with that name.');
	const [doc, pages] = await Promise.all([
		getBySlug(env.DB, CHECKLIST_KIND, params.slug),
		listPages(env.DB)
	]);
	const meta = doc ? readChecklistMeta(doc.meta) : null;
	return {
		slot,
		slug: params.slug,
		doc: doc
			? {
					status: doc.status,
					body: doc.body,
					minutes: meta?.minutes ?? null,
					guide: meta?.guide ?? '',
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
		guides: pages.map((p) => ({ id: p.id, slug: p.slug, title: p.title }))
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

function readMinutes(raw: string): number | null | 'bad' {
	const s = raw.trim();
	if (!s) return null;
	const n = Number(s);
	return Number.isInteger(n) && n > 0 && n < 240 ? n : 'bad';
}

export const actions: Actions = {
	/** Save the working copy; with publish=1, make it live straight after. */
	save: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'checklists.edit', url);
		if (!slotFromSlug(params.slug)) error(404, 'There is no checklist with that name.');
		const f = await request.formData();
		const values = {
			// Forms send line breaks as CRLF; the stored Markdown uses LF.
			body: text(f, 'body').replace(/\r\n?/g, '\n'),
			minutes: text(f, 'minutes'),
			guide: text(f, 'guide'),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		const goLive = text(f, 'publish') === '1';
		const minutes = readMinutes(values.minutes);
		if (minutes === 'bad')
			return fail(400, {
				message: 'Arrive time should be a number of minutes, like 45.',
				field: 'minutes',
				values
			});
		if (!values.note)
			return fail(400, { message: 'Say in a few words what you changed.', field: 'note', values });
		const pages = await listPages(env.DB);
		if (values.guide && !pages.some((p) => p.slug === values.guide))
			return fail(400, {
				message: 'That guide is not there any more. Pick another.',
				field: 'guide',
				values
			});

		let doc = await getBySlug(env.DB, CHECKLIST_KIND, params.slug);
		let base = text(f, 'baseUpdatedAt');
		if (!doc) {
			const made = await createChecklist(env.DB, params.slug, rota);
			if (!made.ok) return fail(400, { message: DOC_PROBLEM_WORDS[made.problem], values });
			doc = made.doc;
			base = doc.updatedAt;
		}
		const r = await saveChecklist(
			env.DB,
			doc,
			{
				body: values.body,
				minutes,
				guide: values.guide,
				note: values.note,
				expectedUpdatedAt: base
			},
			rota
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message: `${doc.updatedBy || 'Someone'} changed this checklist while you were writing. Your text is kept below. Copy what you need, then reload.`,
					values
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		if (goLive) {
			const p = await publish(env.DB, r.doc.id, rota, values.note);
			if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], values });
			return { message: 'Published. Volunteers see this now.', updatedAt: p.doc.updatedAt };
		}
		return {
			message: 'Saved as a draft. Volunteers still see the published version.',
			updatedAt: r.doc.updatedAt
		};
	},

	/** Make the saved working copy live. */
	publish: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'checklists.edit', url);
		const doc = await getBySlug(env.DB, CHECKLIST_KIND, params.slug);
		if (!doc) return fail(404, { message: 'Save the checklist first.' });
		const p = await publish(env.DB, doc.id, rota);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
		return { message: 'Published. Volunteers see this now.', updatedAt: p.doc.updatedAt };
	},

	/** Copy an old version into the working copy (live only once published). */
	restore: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'checklists.edit', url);
		const doc = await getBySlug(env.DB, CHECKLIST_KIND, params.slug);
		if (!doc) return fail(404, { message: 'That checklist is not there.' });
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restore(env.DB, doc.id, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back as a draft. Publish it when it looks right.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	}
};
