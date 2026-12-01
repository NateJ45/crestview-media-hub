// One service's usual order of service (/admin/content/order/traditional). Layout guards do not
// cover form actions, so the load and every action check 'order.edit'. Saving changes only the
// working copy; the team sees it once it is published, and a live run already going keeps the
// order it started with. Archive items in the list, never delete: no action here removes the
// document or a revision.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { ORDERS } from '#lib/content/order.js';
import { defaultOrder, metaFromOrder, rowsFromMeta, serviceFromOrderSlug } from '#lib/order-doc.js';
import { requireCan } from '#lib/server/guards.js';
import {
	DOC_LIMITS,
	DOC_PROBLEM_WORDS,
	listRevisions,
	publish,
	restore
} from '#lib/server/documents.js';
import {
	archiveOrder,
	getOrderDoc,
	metaOfDoc,
	saveOrder,
	unarchiveOrder
} from '#lib/server/order-docs.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, url }) => {
	requireCan(locals, 'order.edit', url);
	const service = serviceFromOrderSlug(params.slug);
	if (!service) error(404, 'There is no order of service with that name.');
	const jobs = [...ORDERS[service].jobs];
	const doc = await getOrderDoc(env.DB, service);
	return {
		service,
		slug: params.slug,
		jobs,
		rows: rowsFromMeta(metaOfDoc(service, doc), jobs),
		builtIn: rowsFromMeta(metaFromOrder(defaultOrder(service)), jobs),
		/** The published order readers see, or null before a publish. */
		live: doc?.published
			? rowsFromMeta(metaOfDoc(service, { ...doc, meta: doc.published.meta }), jobs)
			: null,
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

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

const PUBLISHED =
	'Published. The order page and the next live run use this now. A service already being called keeps the order it started with.';

export const actions: Actions = {
	/** Save the working copy; with publish=1, make it live straight after. */
	save: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'order.edit', url);
		const service = serviceFromOrderSlug(params.slug);
		if (!service) error(404, 'There is no order of service with that name.');
		const f = await request.formData();
		const note = text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note);
		const goLive = text(f, 'publish') === '1';
		let rows: unknown = null;
		try {
			rows = JSON.parse(text(f, 'rows'));
		} catch {
			rows = null;
		}
		if (!Array.isArray(rows))
			return fail(400, { message: 'The list did not arrive. Reload and try again.' });
		if (!note)
			return fail(400, { message: 'Say in a few words what you changed.', field: 'note', rows });

		const r = await saveOrder(
			env.DB,
			service,
			rows,
			note,
			rota,
			text(f, 'baseUpdatedAt') || undefined
		);
		if (!r.ok) {
			if (r.problem === 'invalid')
				return fail(400, { message: r.message, problems: r.problems, rows });
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message:
						'Someone changed this order while you were editing. Your changes are kept below. Reload to see theirs, then make them again.',
					rows
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], rows });
		}
		if (goLive) {
			const p = await publish(env.DB, r.doc.id, rota, note);
			if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], rows });
			return { message: PUBLISHED, updatedAt: p.doc.updatedAt };
		}
		return {
			message: 'Saved as a draft. Everyone still sees the published order.',
			updatedAt: r.doc.updatedAt
		};
	},

	/** Make the saved working copy live. */
	publish: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'order.edit', url);
		const service = serviceFromOrderSlug(params.slug);
		if (!service) error(404, 'There is no order of service with that name.');
		const doc = await getOrderDoc(env.DB, service);
		if (!doc) return fail(404, { message: 'Save the order first.' });
		const p = await publish(env.DB, doc.id, rota);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
		return { message: PUBLISHED, updatedAt: p.doc.updatedAt };
	},

	/** Copy an old version into the working copy (live only once published). */
	restore: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'order.edit', url);
		const service = serviceFromOrderSlug(params.slug);
		if (!service) error(404, 'There is no order of service with that name.');
		const doc = await getOrderDoc(env.DB, service);
		if (!doc) return fail(404, { message: 'That order is not there.' });
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restore(env.DB, doc.id, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back as a draft. Publish it when it looks right.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Back to the built-in order: hides the document, keeps every version. */
	archive: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'order.edit', url);
		const service = serviceFromOrderSlug(params.slug);
		if (!service) error(404, 'There is no order of service with that name.');
		const r = await archiveOrder(env.DB, service, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The hub uses the built-in list again.', updatedAt: r.doc.updatedAt };
	},

	/** Bring an archived order back. */
	unarchive: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'order.edit', url);
		const service = serviceFromOrderSlug(params.slug);
		if (!service) error(404, 'There is no order of service with that name.');
		const r = await unarchiveOrder(env.DB, service, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'Your list is back.', updatedAt: r.doc.updatedAt };
	}
};
