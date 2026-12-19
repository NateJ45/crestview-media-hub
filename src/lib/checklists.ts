// Checklists as editable documents (kind 'checklist' in `documents`). Pure: no server
// imports, so the editor preview and the server read a checklist the same way.
//
// A checklist is one Markdown body in the shared editor's dialect. Its steps are the FIRST
// top-level numbered list ("Numbered steps" block). Each step's first paragraph is the step
// people tick; anything else inside the step (a "why" paragraph, a picture, an "If this
// goes wrong" box with a guide link) is shown under it. Text before the list is an intro;
// text after it is shown below the steps.
//
// Ticks are saved against a step id, not its position, so moving or adding steps never
// moves anyone's ticks. The ids live in meta.stepIds, one per step in order, and are
// re-matched on every save (assignStepIds). Steps brought in from the Sheet keep their old
// position as their id ("0", "1", ...), so ticks saved before the move keep working; new
// steps get a letter-first id that can never clash with those.
import { byServiceTime } from './service-sort.js';
import { parseWiki, plainText } from '#lib/editor/markdown.js';
import type { Block } from '#lib/editor/types.js';

export const CHECKLIST_KIND = 'checklist';
export const CHECKLIST_SERVICES = ['Traditional', 'Contemporary'] as const;
export const CHECKLIST_ROLES = ['Sound', 'ProPresenter', 'Stream', 'Camera'] as const;
export type ChecklistService = (typeof CHECKLIST_SERVICES)[number];
export type ChecklistRole = (typeof CHECKLIST_ROLES)[number];

/** Every slot. Lists show them as `checklistSlots()` gives them. */
export const CHECKLIST_SLOTS: { service: ChecklistService; role: ChecklistRole }[] =
	CHECKLIST_SERVICES.flatMap((service) => CHECKLIST_ROLES.map((role) => ({ service, role })));

/** Every slot as lists show them: the earlier service's first. */
export const checklistSlots = () => {
	const byTime = byServiceTime();
	return CHECKLIST_SLOTS.toSorted((a, b) => byTime(a.service, b.service));
};

/** The permanent slug of a slot: "traditional-sound". */
export function checklistSlug(service: string, role: string): string {
	return `${service}-${role}`.toLowerCase();
}

export function slotFromSlug(
	slug: string
): { service: ChecklistService; role: ChecklistRole } | null {
	return CHECKLIST_SLOTS.find((s) => checklistSlug(s.service, s.role) === slug) ?? null;
}

/** A step id: the old Sheet position ("0".."99") or a letter then 5 to 11 letters or digits. */
export const STEP_ID_RE = /^(?:\d{1,2}|[a-z][a-z0-9]{5,11})$/;

export interface ChecklistMeta {
	service: ChecklistService;
	role: ChecklistRole;
	/** Arrive this many minutes before the service; null = not said. */
	minutes: number | null;
	/** The guide this checklist belongs to (a wiki slug), '' for none. */
	guide: string;
	/** One id per step, in order. */
	stepIds: string[];
}

export interface ParsedStep {
	/** The words people tick: the step's first paragraph as plain text. */
	text: string;
	/** Everything else inside the step: why, a picture, an "If this goes wrong" box. */
	more: Block[];
}

export interface ParsedChecklist {
	intro: Block[];
	steps: ParsedStep[];
	after: Block[];
}

const textOf = (b: Block): string => plainText({ blocks: [b], headings: [] });

export function parseChecklist(body: string): ParsedChecklist {
	const { blocks } = parseWiki(body);
	const at = blocks.findIndex((b) => b.t === 'steps');
	if (at < 0) return { intro: blocks, steps: [], after: [] };
	const list = blocks[at] as Extract<Block, { t: 'steps' }>;
	const steps = list.items.map((item) => {
		const [first, ...rest] = item;
		// A step that starts with a picture or a box has no words of its own: show it all below.
		if (!first || first.t !== 'p') return { text: '', more: item };
		return { text: textOf(first), more: rest };
	});
	return { intro: blocks.slice(0, at), steps, after: blocks.slice(at + 1) };
}

/** A new step id: a letter, then random letters and digits. */
export function newStepId(rand: () => number = Math.random): string {
	const abc = 'abcdefghijklmnopqrstuvwxyz';
	const all = abc + '0123456789';
	let id = abc[Math.floor(rand() * abc.length)];
	for (let i = 0; i < 7; i++) id += all[Math.floor(rand() * all.length)];
	return id;
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Ids for the steps of a new version, matched against earlier versions' steps
 * (`before`: text and id pairs, most important first). A step keeps its id when its words
 * are unchanged (wherever it moved to); a step whose words changed keeps the id of the old
 * step in the same place if nothing else claimed it (a wording tweak); anything else is new.
 */
export function assignStepIds(
	before: { text: string; id: string }[][],
	texts: string[],
	make: () => string = () => newStepId()
): string[] {
	const used = new Set<string>();
	const out: (string | null)[] = texts.map(() => null);
	const pool = before.flat();
	// 1. Same words.
	texts.forEach((t, i) => {
		const hit = pool.find(
			(p) => !used.has(p.id) && STEP_ID_RE.test(p.id) && norm(p.text) === norm(t)
		);
		if (hit) {
			out[i] = hit.id;
			used.add(hit.id);
		}
	});
	// 2. Changed words, same place (in the most recent version).
	const recent = before[0] ?? [];
	texts.forEach((_, i) => {
		const old = recent[i];
		if (out[i] || !old || used.has(old.id) || !STEP_ID_RE.test(old.id)) return;
		if (texts.some((t) => norm(t) === norm(old.text))) return;
		out[i] = old.id;
		used.add(old.id);
	});
	// 3. New.
	return out.map((id) => {
		if (id) return id;
		let n = make();
		while (used.has(n)) n = make();
		used.add(n);
		return n;
	});
}

/** Pair steps with their ids from meta (an id per position; a missing one is the position). */
export function pairSteps(steps: ParsedStep[], ids: readonly string[] | undefined) {
	return steps.map((s, i) => ({ text: s.text, id: ids?.[i] ?? String(i) }));
}

/** Backslash-escape what Markdown would read as formatting, so Sheet text stays as written. */
export function escapeMarkdownText(s: string): string {
	return s
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/([\\`*_[\]<>#|~!])/g, '\\$1')
		.replace(/&/g, '\\&')
		.replace(/^(\d+)([.)])/, '$1\\$2')
		.replace(/^([-+])(\s|$)/, '\\$1$2');
}

/** The Markdown body for a list of plain Sheet steps. */
export function stepsToMarkdown(steps: readonly string[]): string {
	return steps.map((s, i) => `${i + 1}. ${escapeMarkdownText(s)}`).join('\n') + '\n';
}

/** Reads and cleans a meta object from the documents table. */
export function readChecklistMeta(raw: Record<string, unknown>): ChecklistMeta | null {
	const service = CHECKLIST_SERVICES.find((s) => s === raw.service);
	const role = CHECKLIST_ROLES.find((r) => r === raw.role);
	if (!service || !role) return null;
	const m = Number(raw.minutes);
	return {
		service,
		role,
		minutes:
			raw.minutes !== null && raw.minutes !== '' && Number.isInteger(m) && m > 0 && m < 240
				? m
				: null,
		guide: typeof raw.guide === 'string' ? raw.guide : '',
		stepIds: Array.isArray(raw.stepIds)
			? raw.stepIds.filter((x): x is string => typeof x === 'string')
			: []
	};
}

/** The blocks the checklist editor offers. */
export const CHECKLIST_BLOCKS = [
	'steps',
	'bullets',
	'tip',
	'careful',
	'fix',
	'note',
	'picture',
	'guide',
	'bold',
	'italic',
	'link',
	'undo',
	'redo'
] as const;
