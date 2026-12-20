// Small wording helpers for Academy editing: the status line under the title, one per kind.
import type {
	CoursesData,
	DocumentsData,
	GuidesData,
	ChecklistsData,
	LinksData,
	PathsData
} from '#lib/server/academy-editing-read.js';

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "12 guides: 2 not published yet, 1 with changes waiting." */
export function guidesStatus(rows: GuidesData['rows']): string {
	const live = rows.map((r) => r.page);
	const drafts = live.filter((p) => p.neverPublished).length;
	const changes = live.filter((p) => !p.neverPublished && p.hasDraft).length;
	const waiting = [
		drafts ? `${drafts} not published yet` : '',
		changes ? `${changes} with changes waiting` : ''
	].filter(Boolean);
	return `${plural(live.length, 'guide')}${waiting.length ? `: ${waiting.join(', ')}` : ', all published'}.`;
}

export function coursesStatus(data: CoursesData): string {
	const drafts = data.items.filter((c) => c.state === 'draft' || c.state === 'changes').length;
	const waiting = [
		drafts ? `${drafts} with words not published yet` : '',
		data.waiting ? `${plural(data.waiting, 'question')} being checked` : ''
	].filter(Boolean);
	return `${plural(data.items.length, 'course')}${waiting.length ? `: ${waiting.join(', ')}` : ', all published'}.`;
}

export function checklistsStatus(slots: ChecklistsData['slots']): string {
	const n = slots.length;
	const waiting = slots.filter((c) => c.state === 'draft' || c.state === 'changes').length;
	return `${plural(n, 'checklist')}${waiting ? `: ${waiting} with words not published yet` : ', all live'}.`;
}

export function documentsStatus(data: DocumentsData): string {
	return `${plural(data.docs.length, 'document')}${data.archived.length ? `, ${data.archived.length} archived` : ''}.`;
}

export const linksStatus = (lists: LinksData['lists']): string =>
	`${plural(lists.length, 'list')} of links`;

export function pathsStatus(paths: PathsData['paths']): string {
	const live = paths.filter((p) => p.status === 'published').length;
	return `${plural(paths.length, 'learning path')}: ${live} published.`;
}

/** The "Everything" view: how many things there are, and what waits for a check. */
export function allStatus(parts: {
	guides?: number;
	courses?: number;
	paths?: number;
	checklists?: number;
	documents?: number;
	links?: number;
	questions?: number;
}): string {
	const n =
		(parts.guides ?? 0) +
		(parts.courses ?? 0) +
		(parts.paths ?? 0) +
		(parts.checklists ?? 0) +
		(parts.documents ?? 0) +
		(parts.links ?? 0);
	const waiting = parts.questions ?? 0;
	return `${plural(n, 'thing')} to edit${waiting ? `, ${plural(waiting, 'question')} waiting for a check` : ''}.`;
}
