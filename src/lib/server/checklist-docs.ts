// Checklists edited in the hub: documents of kind 'checklist' (src/lib/checklists.ts has the
// shape). Readers see published checklist documents only (listChecklists in db.ts). The
// one-time copy from the Sheet is gone (2026-12-11; every live checklist was already a
// document): tests seed the same way from the fixture (checklists.testutil.ts).
//
// These helpers do not check who is asking: routes call requireCan(locals, 'checklists.edit').
import type { Checklist } from '#lib/rota-types.js';
import {
	CHECKLIST_KIND,
	CHECKLIST_SLOTS,
	assignStepIds,
	checklistSlug,
	pairSteps,
	parseChecklist,
	readChecklistMeta,
	slotFromSlug,
	stepsToMarkdown,
	type ChecklistMeta
} from '#lib/checklists.js';
import {
	createDocument,
	getBySlug,
	listDocuments,
	publish,
	saveDraft,
	type Doc
} from './documents.js';
import { listPages } from './wiki.js';
import { guideForJob } from '#lib/wiki/sections.js';

const ROLE_TONE: Record<string, string> = {
	Sound: 'sound',
	ProPresenter: 'pp',
	Stream: 'stream',
	Camera: 'cam'
};

/** A published checklist document as the Checklist every reader uses. */
export function fromPublished(
	slug: string,
	p: { body: string; meta: Record<string, unknown>; at: string; by: string }
): Checklist | null {
	const meta = readChecklistMeta(p.meta);
	if (!meta) return null;
	const parsed = parseChecklist(p.body);
	const ids = pairSteps(parsed.steps, meta.stepIds).map((s) => s.id);
	return {
		service: meta.service,
		role: meta.role,
		minutes: meta.minutes,
		steps: parsed.steps.map((s) => s.text),
		link: meta.guide ? `/wiki/${meta.guide}` : '',
		ids,
		more: parsed.steps.map((s) => s.more),
		intro: parsed.intro,
		after: parsed.after,
		guide: meta.guide,
		doc: { slug, by: p.by, at: p.at }
	};
}

/** Published checklist documents, by slug. */
export async function publishedChecklists(db: D1Database): Promise<Map<string, Checklist>> {
	const docs = await listDocuments(db, CHECKLIST_KIND);
	const out = new Map<string, Checklist>();
	for (const d of docs) {
		if (d.status !== 'published' || !d.published) continue;
		const c = fromPublished(d.slug, d.published);
		if (c) out.set(d.slug, c);
	}
	return out;
}

/** Published checklists in slot order (service, then job): what every reader sees. */
export function orderChecklists(docs: Map<string, Checklist>): Checklist[] {
	const out: Checklist[] = [];
	for (const slot of CHECKLIST_SLOTS) {
		const d = docs.get(checklistSlug(slot.service, slot.role));
		if (d) out.push(d);
	}
	return out;
}

export function checklistMetaOf(d: Doc): ChecklistMeta | null {
	return readChecklistMeta(d.meta);
}

export async function createChecklist(db: D1Database, slug: string, by: string, now = new Date()) {
	const slot = slotFromSlug(slug);
	if (!slot) return { ok: false as const, problem: 'not-found' as const };
	const meta: ChecklistMeta = { ...slot, minutes: null, guide: '', stepIds: [] };
	return createDocument(
		db,
		{
			kind: CHECKLIST_KIND,
			slug,
			title: `${slot.service} ${slot.role}`,
			body: '1. \n',
			meta: { ...meta }
		},
		by,
		now
	);
}

/**
 * Saves the working copy with step ids matched to the last working copy and the live copy,
 * so ticks stay on the steps they were made on.
 */
export async function saveChecklist(
	db: D1Database,
	doc: Doc,
	input: {
		body: string;
		minutes: number | null;
		guide: string;
		note: string;
		expectedUpdatedAt: string;
	},
	by: string,
	now = new Date()
) {
	const meta = checklistMetaOf(doc);
	if (!meta) return { ok: false as const, problem: 'not-found' as const };
	const working = pairSteps(parseChecklist(doc.body).steps, meta.stepIds);
	const live = doc.published
		? pairSteps(
				parseChecklist(doc.published.body).steps,
				readChecklistMeta(doc.published.meta)?.stepIds
			)
		: [];
	const texts = parseChecklist(input.body).steps.map((s) => s.text);
	const next: ChecklistMeta = {
		...meta,
		minutes: input.minutes,
		guide: input.guide,
		stepIds: assignStepIds([working, live], texts)
	};
	return saveDraft(
		db,
		doc.id,
		{
			title: doc.title,
			body: input.body,
			meta: { ...next },
			note: input.note,
			expectedUpdatedAt: input.expectedUpdatedAt
		},
		by,
		now
	);
}
