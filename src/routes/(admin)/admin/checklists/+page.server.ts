// Checklists: one card per service and job. Each is a checklist document edited in the hub
// (src/lib/server/checklist-docs.ts). Readers see published documents only; a slot with a Sheet
// row and no document is shown to nobody until "Bring them in from the Sheet" makes the
// documents once, word for word.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { CHECKLIST_KIND, CHECKLIST_SLOTS, checklistSlug, parseChecklist } from '#lib/checklists.js';
import { listDocuments } from '#lib/server/documents.js';
import { importFromSheet, sheetChecklists } from '#lib/server/checklist-docs.js';
import { audit } from '#lib/server/db.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'checklists.edit', url);
	depends('rota:data');
	const [docs, sheet] = await Promise.all([
		listDocuments(env.DB, CHECKLIST_KIND),
		sheetChecklists(env.DB)
	]);
	const slots = CHECKLIST_SLOTS.map((s) => {
		const slug = checklistSlug(s.service, s.role);
		const d = docs.find((x) => x.slug === slug);
		const fromSheet = sheet.find((c) => c.service === s.service && c.role === s.role);
		const body = d ? (d.published?.body ?? d.body) : null;
		return {
			...s,
			slug,
			state: !d
				? ('sheet' as const)
				: d.status === 'draft'
					? ('draft' as const)
					: d.hasChanges
						? ('changes' as const)
						: ('live' as const),
			steps:
				body !== null ? parseChecklist(body).steps.map((x) => x.text) : (fromSheet?.steps ?? []),
			minutes:
				d && typeof d.meta.minutes === 'number' ? d.meta.minutes : (fromSheet?.minutes ?? null),
			editedBy: d?.updatedBy ?? null,
			editedAt: d?.updatedAt ?? null,
			publishedBy: d?.published?.by ?? null,
			publishedAt: d?.published?.at ?? null,
			inSheet: !!fromSheet
		};
	})
		// A slot with no Sheet row and no document is a job the church does not have
		// (the Contemporary service has no Stream or Camera job today).
		.filter((s) => s.inSheet || s.state !== 'sheet');
	return {
		slots,
		canImport: slots.some((s) => s.state === 'sheet' && s.inSheet)
	};
};

export const actions: Actions = {
	/** Makes a published document from the Sheet's copy for every slot that has none. */
	import: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'checklists.edit', url);
		const r = await importFromSheet(env.DB, rota);
		await audit(env.DB, rota, 'checklists.import', r);
		if (!r.made.length)
			return fail(400, { message: 'Nothing to bring in: every checklist is already in the hub.' });
		return {
			message: `Brought in ${r.made.length} checklist${r.made.length === 1 ? '' : 's'} from the Sheet, word for word. They are live.`
		};
	}
};
