// The hub's Feedback sheet: the words and limits the sheet, the triage list and the server
// share. Pure, no bindings.
import { jobKeyOf, jobRecord } from './catalog.js';
import { inWorshipArea } from './worship-access.js';

export const FEEDBACK_KINDS = [
	{ id: 'broke', label: 'Something broke', icon: 'wrench' },
	{ id: 'confusing', label: 'Confusing', icon: 'search' },
	{ id: 'idea', label: 'Idea', icon: 'plus' }
] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]['id'];
export const isFeedbackKind = (v: unknown): v is FeedbackKind =>
	FEEDBACK_KINDS.some((k) => k.id === v);
export const kindInfo = (id: string) =>
	FEEDBACK_KINDS.find((k) => k.id === id) ?? FEEDBACK_KINDS[1];

export const FEEDBACK_STATES = [
	{ id: 'new', label: 'New' },
	{ id: 'noted', label: 'Noted' },
	{ id: 'done', label: 'Done' }
] as const;
export type FeedbackState = (typeof FEEDBACK_STATES)[number]['id'];
export const isFeedbackState = (v: unknown): v is FeedbackState =>
	FEEDBACK_STATES.some((s) => s.id === v);

/**
 * Whose leaders look after a guide: the worship team's own shelf is theirs, else from the jobs on it
 * (stored by colour, "pp"), the Creative team's only when every job is theirs.
 */
export function guideTeam(jobs: readonly string[], area = ''): 'av' | 'creative' | 'worship' {
	if (inWorshipArea(area)) return 'worship';
	const teams = jobs.map((j) => jobRecord(jobKeyOf(j))?.team);
	return teams.length && teams.every((t) => t === 'creative') ? 'creative' : 'av';
}

/** A note about a guide or a lesson: its own words, opened for editing (`EditHere.arrive`). */
export function fixDoor(f: { doing: string; path: string }): string | null {
	const at = f.path.split(/[?#]/)[0];
	return at && /^Reading the (guide|lesson) "/.test(f.doing) ? `${at}?edit=1` : null;
}

export const DOING_MAX = 200;
export const MESSAGE_MAX = 1000;
/** How many one person may send in 24 hours. */
export const PER_PERSON_PER_DAY = 10;

/** The page's path only: no query, no fragment, and nothing after a signed-link prefix. */
export function cleanPath(v: unknown): string {
	if (typeof v !== 'string' || !v.startsWith('/') || v.startsWith('//')) return '';
	const path = v.split(/[?#]/)[0];
	const signed = path.match(/^\/(go|cal)\//);
	return (signed ? `/${signed[1]}` : path).slice(0, 200);
}
