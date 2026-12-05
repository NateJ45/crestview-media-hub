// Booth map plans (docs/BOOTH-MAP-PLAN.md slice 5): the pure parts. A plan is a named change to one
// map; its planned and retiring boxes and lines carry its id. There is no price or cost anywhere:
// the shopping sheet is only a link. Pure, shared by the server and the pages.

export const PLAN_STAGES = ['idea', 'agreed', 'ordered', 'installed', 'dropped'] as const;
export type PlanStage = (typeof PLAN_STAGES)[number];

export const STAGE_WORDS: Record<PlanStage, string> = {
	idea: 'Idea',
	agreed: 'Agreed',
	ordered: 'Ordered',
	installed: 'Installed',
	dropped: 'Dropped'
};

/** Stages a leader may pick. Installed and Dropped come only from their own buttons. */
export const PICKABLE_STAGES: PlanStage[] = ['idea', 'agreed', 'ordered'];
/** A plan still open: it can be installed or dropped. */
export const isOpenStage = (s: PlanStage) => PICKABLE_STAGES.includes(s);

export const PLAN_LIMITS = { name: 80, notes: 1000, check: 140, checks: 30, url: 300 } as const;

export interface PlanSummary {
	id: string;
	mapId: string;
	name: string;
	stage: PlanStage;
	updatedAt: string;
	checks: number;
	checksDone: number;
}

export interface PlanCheck {
	id: string;
	text: string;
	/** First name of who ticked it, or ''. */
	doneBy: string;
	doneAt: string;
}

export interface GearPlan extends PlanSummary {
	notes: string;
	sheetUrl: string;
	updatedBy: string;
	checkList: PlanCheck[];
}

export interface PlanInput {
	name: string;
	stage: string;
	notes: string;
	sheetUrl: string;
}

export interface PlanClean {
	name: string;
	stage: PlanStage;
	notes: string;
	sheetUrl: string;
}

export type PlanProblems = Partial<
	Record<'name' | 'stage' | 'notes' | 'sheetUrl' | 'check', string>
>;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** An https link and nothing else, no spaces or control characters. */
export function safeSheetUrl(raw: string): string | null {
	const t = raw.trim();
	if (!t) return '';
	if (t.length > PLAN_LIMITS.url || /[\s\u0000-\u001f]/.test(t)) return null;
	try {
		const u = new URL(t);
		return u.protocol === 'https:' ? u.toString() : null;
	} catch {
		return null;
	}
}

export function cleanPlanInput(
	input: PlanInput
): { ok: true; value: PlanClean } | { ok: false; problems: PlanProblems } {
	const problems: PlanProblems = {};
	const name = oneLine(input.name ?? '');
	if (!name) problems.name = 'Give the plan a name.';
	else if (name.length > PLAN_LIMITS.name)
		problems.name = `Keep the name to ${PLAN_LIMITS.name} characters.`;
	const stage = PICKABLE_STAGES.find((s) => s === input.stage);
	if (!stage) problems.stage = 'Pick Idea, Agreed or Ordered.';
	const notes = (input.notes ?? '').trim();
	if (notes.length > PLAN_LIMITS.notes)
		problems.notes = `Keep the notes to ${PLAN_LIMITS.notes} characters.`;
	const sheetUrl = safeSheetUrl(input.sheetUrl ?? '');
	if (sheetUrl === null) problems.sheetUrl = 'Use a full link that starts with https://.';
	if (Object.keys(problems).length || !stage || sheetUrl === null) return { ok: false, problems };
	return { ok: true, value: { name, stage, notes, sheetUrl } };
}

export const cleanCheckText = (raw: string): string | null => {
	const t = oneLine(raw ?? '');
	return t && t.length <= PLAN_LIMITS.check ? t : null;
};
