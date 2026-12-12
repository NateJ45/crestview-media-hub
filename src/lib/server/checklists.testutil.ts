// Seeds the checklist documents from the fixture's frozen Sheet copy (the mirror's
// checklists table), the way the one-time import did live before it was removed (2026-12-11):
// readers see published checklist documents only (listChecklists). Tests only.
import type { Checklist } from '#lib/rota-types.js';
import {
	CHECKLIST_KIND,
	checklistSlug,
	parseChecklist,
	slotFromSlug,
	stepsToMarkdown,
	type ChecklistMeta
} from '#lib/checklists.js';
import { createDocument, getBySlug, publish } from './documents';
import { listPages } from './wiki';
import { guideForJob } from '#lib/wiki/sections.js';

const ROLE_TONE: Record<string, string> = {
	Sound: 'sound',
	ProPresenter: 'pp',
	Stream: 'stream',
	Camera: 'cam'
};

/** The Sheet's frozen copy (the rota mirror): the fixture's copy. */
export async function sheetChecklists(db: D1Database): Promise<Checklist[]> {
	const { results } = await db
		.prepare(`SELECT service, role, minutes, steps, link FROM checklists ORDER BY sort`)
		.all<Omit<Checklist, 'steps'> & { steps: string }>();
	return results.map((c) => ({ ...c, steps: JSON.parse(c.steps) as string[] }));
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
export function seedChecklists(db: D1Database) {
	return importFromSheet(db, 'Import', new Date('2026-11-01T12:00:00Z'));
}
