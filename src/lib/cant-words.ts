// "I can't" for a band seat or a choir Sunday (docs/REFERENCE.md "Band and choir: I can't"): the words that
// say who is told, the same on the service page, My Schedule and the band's own page, and the one
// cleaning of a typed reason. Pure. The form is `components/worship/WorshipCant.svelte`.

/** A reason longer than this is cut. */
export const REASON_MAX = 400;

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

/** Who is told when this is sent, in full, before the press. */
export function toldWords(i: { band: boolean; picked: string[]; asks: boolean }): string {
	const leaders = i.band
		? 'The worship leaders are told, so they can find cover.'
		: 'The worship leaders see your answer in the hub.';
	const names = [...new Set(i.picked)];
	if (!names.length) return `${leaders} Nobody else is told.`;
	if (!i.asks)
		return `${leaders} They also see that you suggested ${list(names)}. Nobody else is told.`;
	const many = names.length > 1;
	return (
		`${leaders} ${list(names)} ${many ? 'each get' : 'gets'} one email asking if they can do it, ` +
		`unless they have turned these emails off. A child's goes to their linked parent or guardian. ` +
		`It does not say why, and it does not put them on.`
	);
}
