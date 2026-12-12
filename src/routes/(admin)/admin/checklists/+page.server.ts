// Checklists: one card per service and job. Each is a checklist document edited in the hub
// (src/lib/server/checklist-docs.ts). Readers see published documents only. The one-time copy
// from the Sheet is gone (all six were in the hub by 2026-12-11, checked live): a slot with no
// document is a job the church does not have (the Contemporary service has no Stream or Camera).
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { CHECKLIST_KIND, CHECKLIST_SLOTS, checklistSlug, parseChecklist } from '#lib/checklists.js';
import { listDocuments } from '#lib/server/documents.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'checklists.edit', url);
	depends('rota:data');
	const docs = await listDocuments(env.DB, CHECKLIST_KIND);
	const slots = CHECKLIST_SLOTS.flatMap((s) => {
		const slug = checklistSlug(s.service, s.role);
		const d = docs.find((x) => x.slug === slug);
		if (!d) return [];
		const body = d.published?.body ?? d.body;
		return [
			{
				...s,
				slug,
				state:
					d.status === 'draft'
						? ('draft' as const)
						: d.hasChanges
							? ('changes' as const)
							: ('live' as const),
				steps: parseChecklist(body).steps.map((x) => x.text),
				minutes: typeof d.meta.minutes === 'number' ? d.meta.minutes : null,
				editedBy: d.updatedBy ?? null,
				editedAt: d.updatedAt ?? null,
				publishedBy: d.published?.by ?? null,
				publishedAt: d.published?.at ?? null
			}
		];
	});
	return { slots };
};
