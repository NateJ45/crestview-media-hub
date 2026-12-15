// The order of service as it is sent (docs/SERVICE-PAGE-PLAN.md section 4 "The send", slice 9).
// Pure, so the email, the print page, the review sheet and the specs draw the same rows. Only what
// a leader typed into the order: start time, title and key, who leads, length and one note per
// team. Never cues, never the file's words, never lyrics (no item field can hold a verse).
import {
	clockWords,
	lengthWords,
	liveItems,
	totalLength,
	totalWords
} from './service-order-edit.js';
import { NOTE_TEAMS, songKeyOf, type NoteTeam, type ServiceItem } from './service-order.js';

export const NOTE_WORDS: Record<NoteTeam, string> = {
	av: 'AV',
	worship: 'Worship',
	creative: 'Creative'
};

export interface SentRow {
	section: string;
	/** "9:04 am", or "+4:30" when the service has no time. */
	start: string;
	/** "4:30", or '' when not given. */
	length: string;
	title: string;
	/** A song's key, '' otherwise. */
	key: string;
	who: string;
	notes: { team: string; text: string }[];
}

/**
 * The copy a send stores: removed items left out, each song's key frozen as it reads now (from the
 * setlist when the row is on it) and booth cues dropped, so the stored copy is exactly what went.
 */
export function freezeItems(
	items: readonly ServiceItem[],
	setlistKeys: ReadonlyMap<number, string> = new Map()
): ServiceItem[] {
	return liveItems(items).map((i) => ({
		...i,
		cues: {},
		songKey: i.kind === 'song' ? songKeyOf(i, setlistKeys) : '',
		setlistId: null
	}));
}

/** The rows the email and the print page draw, in order, with the running start times. */
export function sentRows(items: readonly ServiceItem[], startAt: number | null): SentRow[] {
	let secs = 0;
	return liveItems(items).map((i) => {
		const start =
			startAt === null ? `+${lengthWords(secs) || '0:00'}` : clockWords(startAt + secs / 60);
		secs += i.length;
		return {
			section: i.section,
			start,
			length: lengthWords(i.length),
			title: i.title,
			key: i.kind === 'song' ? i.songKey : '',
			who: i.who,
			notes: NOTE_TEAMS.filter((t) => (i.notes[t] ?? '').trim()).map((t) => ({
				team: NOTE_WORDS[t],
				text: (i.notes[t] ?? '').trim()
			}))
		};
	});
}

/** "1 h 4 min, ending about 10:04 am" for the foot of the order. */
export function totalLine(items: readonly ServiceItem[], startAt: number | null): string {
	const secs = totalLength(items);
	if (!secs) return '';
	const end = startAt === null ? '' : `, ending about ${clockWords(startAt + secs / 60)}`;
	return `${totalWords(secs)}${end}`;
}

/** "Sent on Thursday 17 December at 7:40 pm" in church time. */
export function sentWords(at: string): string {
	const d = new Date(at);
	if (Number.isNaN(d.getTime())) return '';
	const day = d.toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone: 'America/New_York'
	});
	const time = d
		.toLocaleTimeString('en-US', {
			hour: 'numeric',
			minute: '2-digit',
			timeZone: 'America/New_York'
		})
		.toLowerCase();
	return `${day} at ${time}`;
}

export const peopleWords = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

// ---------- the review sheet ----------

export const RECIPIENT_GROUPS = ['service', 'pastors', 'leaders', 'added'] as const;
export type RecipientGroup = (typeof RECIPIENT_GROUPS)[number];

export const GROUP_WORDS: Record<RecipientGroup, string> = {
	service: 'Everyone on that service',
	pastors: 'The pastors',
	leaders: 'Band and AV leaders',
	added: 'Always included'
};

/** One person as the review sheet shows them: never an address. */
export interface ReviewPerson {
	key: string;
	/** First name and last initial. */
	name: string;
	group: RecipientGroup;
	/** Has an email on file (their own, or a guardian's for a child). */
	reachable: boolean;
}

/** What the review sheet is given when it opens (order-actions.ts `orderReview`). */
export interface OrderReview {
	people: ReviewPerson[];
	never: { key: string; name: string }[];
	known: { key: string; name: string }[];
	/** The email as it will look, with placeholder stop links. */
	preview: { subject: string; preheader: string; html: string; text: string };
	/** The hub can send email (a sender, and MAIL_ORDER not "off"). */
	on: boolean;
	/** Test mode (MAIL_TEST_TO): every email goes to the test address only. */
	test: boolean;
	/** Emails left today for anything but sign-in. */
	left: number;
	/** The order version this review is for: the send names it. */
	version: number;
}

/** The send's state as the editor shows it. */
export interface EditorSend {
	id: string;
	at: string;
	recipients: number;
	/** First name of who pressed. */
	by: string;
	/** Waiting for the pull (Cancel works), going out, or done. */
	state: 'waiting' | 'sending' | 'sent';
	test: boolean;
	/** The order was changed after this send: "Send an update" is offered. */
	changedSince: boolean;
	/** `orderSig` of what was sent, so the editor sees a change as it is typed. */
	sig: string;
}

/** The keys a send goes to: on the list, with an address, and switched on in the review. */
export function chosenKeys(people: readonly ReviewPerson[], on: readonly string[]): string[] {
	const want = new Set(on.map((k) => k.trim().toLowerCase()));
	return people
		.filter((p) => p.reachable && want.has(p.key.trim().toLowerCase()))
		.map((p) => p.key);
}

/** What a reader would notice in one item: never the cues, and a song's key by its words only. */
export const orderSig = (items: readonly ServiceItem[]) =>
	JSON.stringify(
		liveItems(items).map((i) => [
			i.id,
			i.section,
			i.title,
			i.kind,
			i.who,
			i.length,
			i.notes,
			i.songId
		])
	);

/** The order changed after it was sent: "Send an update" is offered only then. */
export const changedSinceSent = (sent: readonly ServiceItem[], working: readonly ServiceItem[]) =>
	orderSig(sent) !== orderSig(working);
