// The youth OK-to-post list's pure rules (docs/REFERENCE.md "Social desk", youth account; table
// `youth_ok`, migration 0124). A young person who is not a hub user, cleared to be recognisable
// in a youth post because a guardian's permission is on file in the youth leader's own records.
// The hub keeps a first name and its own reference only: never a surname, contact details or a
// date of birth. Tested in youth-ok.spec.ts.

export const FIRST_NAME_MAX = 24;

/**
 * A first name, tidied, or null. Letters (any alphabet), hyphens and apostrophes, with at most
 * one space for a two-part first name ("Mary Kate"). Digits, @, dots and anything that looks
 * like contact details are refused, so a surname or a number has nowhere to hide.
 */
export function cleanFirstName(raw: unknown): string | null {
	const s = String(raw ?? '')
		.replace(/\s+/g, ' ')
		.trim();
	if (!s || s.length > FIRST_NAME_MAX) return null;
	if (!/^[\p{L}][\p{L}'’-]*( [\p{L}][\p{L}'’-]*)?$/u.test(s)) return null;
	return s;
}

export const FIRST_NAME_WORDS =
	'Type a first name only: letters, up to 24, no surname, numbers or contact details.';

// A short reference the approver writes on the paper form, so the two can be matched without a
// surname. No 0/O or 1/I, so it reads back without mistakes.
const REF_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A new reference like "Y-7KQ3" (from random bytes; the server checks it is unused). */
export function newOkRef(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(4))): string {
	return `Y-${[...bytes.subarray(0, 4)].map((b) => REF_LETTERS[b % REF_LETTERS.length]).join('')}`;
}
export const isOkRef = (v: unknown): v is string =>
	typeof v === 'string' && /^Y-[A-HJ-NP-Z2-9]{4}$/.test(v);

export const END_REASONS = [
	{ key: 'withdrawn', label: 'Permission taken back' },
	{ key: 'left', label: 'Left the group' },
	{ key: 'mistake', label: 'Added by mistake' }
] as const;
export type EndReason = (typeof END_REASONS)[number]['key'];
export const isEndReason = (v: unknown): v is EndReason => END_REASONS.some((r) => r.key === v);
export const endWords = (k: string | null | undefined) =>
	END_REASONS.find((r) => r.key === k)?.label ?? '';

/** A youth card that links someone no longer on the list: what the approver is told. */
export const ENDED_LINK_WORDS =
	'Someone picked as in this post is no longer on the OK to post list. Check who is in it again.';
