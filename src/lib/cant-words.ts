// "I can't" for a band seat or a choir Sunday (docs/REFERENCE.md "Band and choir: I can't"): the words that
// say who is told, the same on the service page, My Schedule and the band's own page, and the one
// cleaning of a typed reason. Pure. The form is `components/worship/WorshipCant.svelte`.

/** A reason longer than this is cut. */
export const REASON_MAX = 400;

/**
 * What a form sends (`told`) when it said the person suggested is asked, who by, and that the worship
 * leaders' email carries the reason. A tab from before that sends nothing, so none of it is done.
 */
export const TOLD = 2;
export const saidSo = (f: FormData): boolean => f.get('told') === String(TOLD);

/** What a person typed, as it is kept: single spaces, no line breaks, never longer than the limit. */
export const cleanReason = (v: unknown): string =>
	typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, REASON_MAX) : '';

/** One thing being declined: a band seat by its service (row id and service), or a choir Sunday. */
export type WorshipAsk = { kind: 'band'; serviceKey: string } | { kind: 'choir'; date: string };

export const askKey = (a: WorshipAsk): string =>
	a.kind === 'band' ? `band:${a.serviceKey}` : `choir:${a.date}`;

/** Where the form reads who could do it instead. */
export const coverUrl = (a: WorshipAsk): string =>
	a.kind === 'band'
		? `/worship-team/cover?serviceKey=${encodeURIComponent(a.serviceKey)}`
		: `/worship-team/cover?date=${a.date}`;

export interface CoverPick {
	/** Opaque: the server turns it back into a person. */
	key: string;
	/** First name, with an initial only when two match. */
	label: string;
}

export interface CoverChoices {
	people: CoverPick[];
	/** Band and choir emails are on, so a suggestion really sends one. */
	asks: boolean;
}

/** What a person has chosen on the form, by `askKey`. */
export interface CantState {
	picks: Record<string, string>;
	reason: string;
}

const list = (names: string[]) =>
	names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** What picking somebody does, before the press: the same for AV, the band and the choir. */
export const askWords = (names: string[]): string =>
	`${list(names)} will ${names.length > 1 ? 'each ' : ''}get one message asking if they can do it. ` +
	`It says you suggested them, never why you can't make it. It is only a question: nobody is put on ` +
	`unless they say yes or a leader puts them on. If the hub can't ask them, the leaders will follow it up.`;

// After the press. Never why somebody is not asked: that could say they are away.
export const willAskWords = (names: string[]): string =>
	names.length ? `${list(names)} will be asked.` : '';
export const followUpWords = (names: string[]): string =>
	names.length ? `The leaders will follow it up with ${list(names)}.` : '';
export const notAskedWords = (): string => 'The leaders will follow up the person you picked.';
/** After "I can make it after all", when somebody had already been asked. */
export const backWords = (names: string[]): string =>
	names.length
		? `${list([...new Set(names)])} had already been asked. The message's link now says they are not needed.`
		: '';

/** One message from its parts, leaving out the empty ones. */
export const sayAll = (...parts: string[]): string => parts.filter(Boolean).join(' ');

/** For the leaders: what the person who can't make it said about somebody else. */
export const suggestedWords = (d: {
	person: string;
	suggested?: string;
	told?: boolean;
}): string =>
	!d.suggested
		? ''
		: d.told
			? `${d.person} suggested ${d.suggested}`
			: `${d.person} says ${d.suggested} said yes`;

/** Who is told when this is sent, in full, before the press. */
export function toldWords(i: { band: boolean; picked: string[]; asks: boolean }): string {
	const leaders = i.band
		? 'The worship leaders get this in the hub and by email, so they can find cover.'
		: 'The worship leaders see your answer in the hub.';
	const names = [...new Set(i.picked)];
	if (!names.length) return `${leaders} Nobody else is told.`;
	if (!i.asks)
		return `${leaders} They also see that you suggested ${list(names)}. Nobody else is told.`;
	return `${leaders} ${askWords(names)}`;
}
