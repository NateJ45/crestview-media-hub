// The youth account's rules on the social desk (docs/REFERENCE.md "Social desk", youth account). Pure, so
// they are tested on their own (social-youth.spec.ts) and shared by the server and the pages.
// Calm states only: nothing here is red, counts down or compares people. The hub plans and
// records; the posting happens in the apps. Everything here is dormant while the hub setting
// "Youth account" is off.
import type { PostState } from './social.js';

export type YouthMoveProblem =
	'not-allowed' | 'approve-only' | 'checklist' | 'people' | 'not-safe' | 'same' | 'missing';

export const YOUTH_MOVE_WORDS: Record<YouthMoveProblem, string> = {
	'not-allowed': 'A post moves one step at a time.',
	'approve-only':
		'An adult approver moves a youth post to Ready to post. Press Ask for a check instead.',
	checklist: 'Tick every line of the youth checklist first.',
	people: 'An approver needs to check who is in the pictures first.',
	'not-safe': 'Something on this post is not cleared to post yet. The post card says what.',
	same: 'It is already there.',
	missing: 'That post is not on the board any more. Reload to see the latest.'
};

const ORDER: PostState[] = ['idea', 'making', 'ready', 'posted'];

export interface YouthMoveFacts {
	/** The caller can `social.youth.approve`. */
	approve: boolean;
	/** Every media item is cleared (the same check as Main). */
	safe: boolean;
	/** An approver has checked who is in the pictures. */
	peopleChecked: boolean;
	/** Every line of the youth checklist is ticked. */
	checklistDone: boolean;
	/** Kept for symmetry with Main: youth cards are never made from a sermon clip. */
	clipOk?: boolean;
}

/**
 * May a youth post go from one state to another? Idea and Being made swap freely for anyone
 * who can make. Ready to post (the approval), back from Ready, Posted and back from Posted are
 * the approver's. Ready also needs the youth checklist ticked, the people checked and every
 * picture cleared. One step at a time, as on Main.
 */
export function youthMoveCheck(
	from: PostState,
	to: PostState,
	f: YouthMoveFacts
): YouthMoveProblem | null {
	if (from === to) return 'same';
	const step = ORDER.indexOf(to) - ORDER.indexOf(from);
	if (Math.abs(step) !== 1) return 'not-allowed';
	if (from === 'idea' || (from === 'making' && to === 'idea')) return null;
	// Everything else touches Ready or Posted: approvers only.
	if (!f.approve) return 'approve-only';
	if (to === 'ready' && from === 'making') {
		if (!f.checklistDone) return 'checklist';
		if (!f.peopleChecked) return 'people';
		if (!f.safe) return 'not-safe';
	}
	if (to === 'posted' && !f.safe) return 'not-safe';
	return null;
}

// ---------- caption prompts (never a block) ----------

export const MENTION_PROMPT =
	'Tags and @ mentions: first names only and no tags on the youth account.';
export const SCHOOL_HASHTAG_PROMPT = 'This hashtag may name a school. The approver decides.';

// The long words anywhere in a hashtag; the short ones (hs, ms) only at its start or end, so
// a word like "worships" does not trip it. It is only ever a calm prompt.
const SCHOOLISH = /(school|high|middle|academy|elementary|prep)|^(hs|ms)|(hs|ms)$/i;

/** Calm lines to show beside a youth caption. They never stop a save or a move. */
export function captionPrompts(caption: string): string[] {
	const out: string[] = [];
	if (/(^|[\s(])@\w/.test(caption)) out.push(MENTION_PROMPT);
	const tags = caption.match(/#[\p{L}\p{N}_]+/gu) ?? [];
	if (tags.some((t) => SCHOOLISH.test(t.slice(1)))) out.push(SCHOOL_HASHTAG_PROMPT);
	return out;
}

// ---------- take-downs ----------

export const TAKEDOWN_REASONS = [
	{ key: 'asked-student', label: 'Asked by a student' },
	{ key: 'asked-parent', label: 'Asked by a parent' },
	{ key: 'mistake', label: 'Our mistake' },
	{ key: 'other', label: 'Something else' }
] as const;
export type TakedownReason = (typeof TAKEDOWN_REASONS)[number]['key'];
export const isTakedownReason = (v: unknown): v is TakedownReason =>
	TAKEDOWN_REASONS.some((r) => r.key === v);
export const takedownWords = (k: string | null | undefined) =>
	TAKEDOWN_REASONS.find((r) => r.key === k)?.label ?? '';

// ---------- the approver's note ----------

export const CHANGE_NOTE_MAX = 200;

/** One plain line, up to 200 letters, or null when empty or too long. */
export function cleanChangeNote(raw: unknown): string | null {
	const s = String(raw ?? '')
		.replace(/\s+/g, ' ')
		.trim();
	return s && s.length <= CHANGE_NOTE_MAX ? s : null;
}

/** Waiting for a check: asked for, and still Being made. */
export const waitingForCheck = (p: { state: PostState; checkAskedAt: string | null }): boolean =>
	p.state === 'making' && p.checkAskedAt !== null;

/** The calm word beside a youth card (a key in semantics.ts), or null when there is none. */
export type YouthStatusKey = 'youth-waiting' | 'youth-change' | 'youth-approved' | 'youth-down';
export function youthStatusKey(p: {
	state: string;
	checkAsked: boolean;
	approved: boolean;
	takenDown: boolean;
	changeNote: string;
}): YouthStatusKey | null {
	if (p.takenDown) return 'youth-down';
	if (p.state === 'making' && p.changeNote) return 'youth-change';
	if (p.state === 'making' && p.checkAsked) return 'youth-waiting';
	if ((p.state === 'ready' || p.state === 'posted') && p.approved) return 'youth-approved';
	return null;
}
