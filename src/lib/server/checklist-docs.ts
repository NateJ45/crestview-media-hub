// Checklists edited in the hub: documents of kind 'checklist' (src/lib/checklists.ts has the
// shape). A published checklist document replaces the Sheet's Checklists row for the same
// service and job everywhere the hub reads checklists (listChecklists in db.ts). Slots with
// no published document still read the Sheet copy, so nothing goes blank before the import.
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

/** The Sheet's copy only (the rota mirror). */
export async function sheetChecklists(db: D1Database): Promise<Checklist[]> {
	const { results } = await db
		.prepare(`SELECT service, role, minutes, steps, link FROM checklists ORDER BY sort`)
		.all<Omit<Checklist, 'steps'> & { steps: string }>();
	return results.map((c) => ({ ...c, steps: JSON.parse(c.steps) as string[] }));
}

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

/** The Sheet's rows with any published document in their place, plus slots only the hub has. */
export function mergeChecklists(sheet: Checklist[], docs: Map<string, Checklist>): Checklist[] {
	const seen = new Set<string>();
	const out = sheet.map((c) => {
		const slug = checklistSlug(c.service, c.role);
		seen.add(slug);
		return docs.get(slug) ?? c;
	});
	for (const slot of CHECKLIST_SLOTS) {
		const slug = checklistSlug(slot.service, slot.role);
		const d = docs.get(slug);
		if (d && !seen.has(slug)) out.push(d);
	}
	return out;
}

export function checklistMetaOf(d: Doc): ChecklistMeta | null {
	return readChecklistMeta(d.meta);
}

export interface ImportResult {
	made: string[];
	skipped: string[];
}

/**
 * Brings the Sheet's checklists in as published documents, once per slot: a slot that
 * already has a document is left alone. Wording and order are kept exactly; each step's
 * id is its old position, so ticks saved before keep working.
 */
export async function importFromSheet(
	db: D1Database,
	by: string,
	now = new Date()
): Promise<ImportResult> {
	const [sheet, pages] = await Promise.all([sheetChecklists(db), listPages(db)]);
	const made: string[] = [];
	const skipped: string[] = [];
	for (const c of sheet) {
		const slot = slotFromSlug(checklistSlug(c.service, c.role));
		if (!slot) continue;
		const slug = checklistSlug(slot.service, slot.role);
		if (await getBySlug(db, CHECKLIST_KIND, slug)) {
			skipped.push(slug);
			continue;
		}
		const body = stepsToMarkdown(c.steps);
		const parsed = parseChecklist(body);
		// Refuse rather than change anyone's words.
		const same =
			parsed.steps.length === c.steps.length &&
			parsed.steps.every((s, i) => s.text === c.steps[i].replace(/\s+/g, ' ').trim());
		if (!same) {
			skipped.push(slug);
			continue;
		}
		const meta: ChecklistMeta = {
			service: slot.service,
			role: slot.role,
			minutes: c.minutes ?? null,
			// A hub guide link in the Sheet wins; otherwise the job's usual guide, the same one
			// My checklist already links to (the Sheet's old Drive links are not carried over).
			guide:
				guideSlugFromLink(c.link) ||
				(guideForJob(pages, ROLE_TONE[slot.role], slot.service)?.slug ?? ''),
			stepIds: c.steps.map((_, i) => String(i))
		};
		const r = await createDocument(
			db,
			{
				kind: CHECKLIST_KIND,
				slug,
				title: `${slot.service} ${slot.role}`,
				body,
				meta: { ...meta }
			},
			by,
			now
		);
		if (!r.ok) {
			skipped.push(slug);
			continue;
		}
		await publish(db, r.doc.id, by, 'Brought in from the Sheet', now);
		made.push(slug);
	}
	return { made, skipped };
}

/** "/wiki/sound/desk" or a full hub link to a guide gives "sound/desk"; anything else ''. */
export function guideSlugFromLink(link: string): string {
	const m = /(?:^|\/\/[^/]+)\/wiki\/([a-z0-9/-]+)\/?(?:[#?].*)?$/.exec(link.trim());
	return m ? m[1] : '';
}

/** A new, empty checklist for a slot with nothing yet. */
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
