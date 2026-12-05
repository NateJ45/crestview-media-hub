// Polls and event cards in team chat (build A2, docs/CHAT-NEXT-PLAN.md section 4, docs/REFERENCE.md "Team chat"):
// the pure rules, shared by the + sheet and the server.
//
// A poll is a message whose words are its question. It closes between an hour and a week after it
// is made; the maker may hide the counts until it closes and may let people suggest an option. One
// vote a person (changing it replaces it, taking it back keeps the old row). Counts and first names,
// never a ranking of people. An event card points at an event or a shoot; Yes takes a place only
// through the event and shoot boards' own paths (`takePlace`, `claimShoot`), never a second way.
// Maybe and No are the person's own answer, kept beside the card.

export const MAX_QUESTION = 200;
export const MAX_OPTION = 80;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 10;
/** Hours a poll may stay open: from one hour to one week. */
export const MIN_POLL_HOURS = 1;
export const MAX_POLL_HOURS = 168;

/** The closing times the + sheet offers. */
export const POLL_CLOSES = [
	{ hours: 1, label: 'In an hour' },
	{ hours: 24, label: 'In a day' },
	{ hours: 72, label: 'In three days' },
	{ hours: 168, label: 'In a week' }
] as const;

export type PollProblem = 'question' | 'options' | 'option' | 'same' | 'closes';

export const POLL_WORDS: Record<PollProblem | 'closed' | 'gone' | 'suggest' | 'full', string> = {
	question: 'Write the question (up to 200 characters).',
	options: 'Give two to ten options.',
	option: 'Each option can be up to 80 characters.',
	same: 'Two options say the same thing.',
	closes: 'Pick when the poll closes: from an hour to a week.',
	closed: 'This poll has closed.',
	gone: 'That poll is not here any more.',
	suggest: 'Suggestions are not open on this poll.',
	full: 'This poll already has ten options.'
};

const line = (raw: unknown, max: number): string | null => {
	if (typeof raw !== 'string') return null;
	// eslint-disable-next-line no-control-regex
	const s = raw
		.replace(/[\u0000-\u001f\u007f]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	if (!s || [...s].length > max) return null;
	return s;
};

/** One option's words, or null. */
export const cleanOption = (raw: unknown): string | null => line(raw, MAX_OPTION);

export interface PollInput {
	question: string;
	options: string[];
	hours: number;
	hideResults: boolean;
	suggest: boolean;
}

/** Check a new poll from the + sheet. Empty option rows are dropped first. */
export function cleanPoll(
	raw: unknown
): { ok: true; poll: PollInput } | { ok: false; problem: PollProblem } {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const question = line(r.question, MAX_QUESTION);
	if (!question) return { ok: false, problem: 'question' };
	const given = Array.isArray(r.options) ? r.options : [];
	const filled = given.filter((o) => typeof o === 'string' && o.trim());
	if (filled.length < MIN_OPTIONS || filled.length > MAX_OPTIONS)
		return { ok: false, problem: 'options' };
	const options: string[] = [];
	for (const o of filled) {
		const c = cleanOption(o);
		if (!c) return { ok: false, problem: 'option' };
		if (options.some((x) => x.toLowerCase() === c.toLowerCase()))
			return { ok: false, problem: 'same' };
		options.push(c);
	}
	const hours = Number(r.hours);
	if (!Number.isInteger(hours) || hours < MIN_POLL_HOURS || hours > MAX_POLL_HOURS)
		return { ok: false, problem: 'closes' };
	return {
		ok: true,
		poll: { question, options, hours, hideResults: !!r.hideResults, suggest: !!r.suggest }
	};
}

/** One option as a reader sees it. `count` and `names` are null while the counts are hidden. */
export interface PollOptionView {
	id: number;
	label: string;
	count: number | null;
	names: string[] | null;
	mine: boolean;
	/** Someone suggested it (not the maker). */
	suggested: boolean;
}

export interface PollView {
	closesAt: string;
	closed: boolean;
	hideResults: boolean;
	suggest: boolean;
	/** How many people have voted (always shown: a count, never who). */
	voters: number;
	options: PollOptionView[];
	/** The maker or a leader may close it early. */
	mayClose: boolean;
	/** May this reader vote (room open to them for posting, poll open)? */
	mayVote: boolean;
}

/** Are this poll's counts shown to readers now? Hidden ones show once it closes. */
export const countsShown = (p: { hideResults: boolean; closed: boolean }) =>
	!p.hideResults || p.closed;

/** "Closes in 3 hours", "Closes tomorrow", "Closed". Calm words, never a countdown. */
export function closesWords(closesAt: string, closed: boolean, now = new Date()): string {
	if (closed) return 'Closed';
	const ms = new Date(closesAt).getTime() - now.getTime();
	if (ms <= 0) return 'Closed';
	const h = ms / 3_600_000;
	if (h < 1) return 'Closes within the hour';
	if (h < 24) return `Closes in ${Math.round(h)} hour${Math.round(h) === 1 ? '' : 's'}`;
	const d = Math.round(h / 24);
	return d <= 1 ? 'Closes in a day' : `Closes in ${d} days`;
}

/** The share of votes for the bar's width (0 to 100). */
export const share = (count: number | null, voters: number) =>
	count === null || voters <= 0 ? 0 : Math.round((count / voters) * 100);

// ---------- event cards ----------

export type CardKind = 'event' | 'shoot';
export type CardAnswer = 'yes' | 'maybe' | 'no';
export const isCardKind = (v: unknown): v is CardKind => v === 'event' || v === 'shoot';
export const isCardAnswer = (v: unknown): v is CardAnswer =>
	v === 'yes' || v === 'maybe' || v === 'no';

/** A place a Yes can take: an event role, or a shoot's job on a "both" shoot. */
export interface CardChoice {
	id: string;
	label: string;
	open: number;
}

export type CardView =
	| { kind: CardKind; hidden: true }
	| {
			kind: CardKind;
			hidden?: false;
			id: string;
			title: string;
			when: string;
			place: string;
			/** First names of people holding a place (from the board itself). */
			going: string[];
			maybe: string[];
			no: number;
			open: number;
			/** The reader's own answer: 'yes' only when they hold a place. */
			mine: CardAnswer | null;
			/** Where to see it, give a place back or pick another. */
			href: string;
			/** The places a Yes could take; one means Yes takes it at once. */
			choices: CardChoice[];
			/** Past, archived, closed or full: no Yes. */
			closed: boolean;
			/** May this reader say Yes at all (on the rota, the board open to them)? */
			mayTake: boolean;
	  };

export const CARD_WORDS = {
	missing: 'That is not on the board any more.',
	closed: 'This one is closed now.',
	full: 'Every place is taken.',
	already: 'You already have a place on this.',
	trained: 'That place needs someone trained in the job.',
	pick: 'Pick which place you want.',
	notyou: 'Taking a place is for people on the rota.',
	cant: 'That did not work. Open it on its board instead.'
} as const;
