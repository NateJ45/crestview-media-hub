// The service page: one page per service date, for every team (`/my/schedule/<date>`,
// docs/SERVICE-PAGE-PLAN.md, docs/REFERENCE.md "Service page"). This file is the shared, pure side:
// the types the loader fills and the tabs draw, the tab list, and the counting, folding, naming and
// ordering rules, so each can be tested without a database. Nothing here reads a table.
import { plural } from './format.js';
import type { OrderEditorData } from './service-order-edit.js';
import type { ServiceName } from '#lib/team.js';
import { addedJobTeams } from '#lib/team-reach.js';
import type { YourPart } from './your-part.js';
import type { OrderView } from './order-rows.js';
import type { ServiceMusic } from './music.js';
import type { MusicSendView } from './music-send.js';
import type { LateChange } from './order-late.js';
import type { LeadPart } from '#lib/service-lead.js';

import type { FilesPart } from './service-files.js';
import type { ShootsPart } from './service-shoots.js';
import type { TimesPart } from './service-times.js';

/**
 * The views of one service, in the order the phone's menu lists them. From 1024px Order and Teams
 * share the middle and the others are sections of the left column. A view whose part the viewer does
 * not have is not drawn. `people` is the address people already have; it is called Teams on screen.
 */
export const SERVICE_TABS = [
	{ id: 'order', label: 'Order' },
	{ id: 'people', label: 'Teams' },
	{ id: 'times', label: 'Times' },
	{ id: 'shoots', label: 'Shoots' },
	{ id: 'files', label: 'Files' },
	{ id: 'notes', label: 'Notes' }
] as const;
/** The views that take the middle of the page at a computer. */
export const MIDDLE_TABS: readonly ServiceTab[] = ['order', 'people'];
export type ServiceTab = (typeof SERVICE_TABS)[number]['id'];
export const SERVICE_TAB_IDS: readonly ServiceTab[] = SERVICE_TABS.map((t) => t.id);

/** The teams on the page, in the fixed order they are drawn. */
export const PAGE_TEAMS = [
	{ id: 'av', label: 'AV Team' },
	{ id: 'band', label: 'Band' },
	{ id: 'creative', label: 'Creative' }
] as const;
export type PageTeam = (typeof PAGE_TEAMS)[number]['id'];
export const PAGE_TEAM_IDS: readonly PageTeam[] = PAGE_TEAMS.map((t) => t.id);
/**
 * Whose a team card is: one of the three, or the key of a team added in the hub, which has a card
 * only where it has a place (docs/TEAMS-AS-DATA-AUDIT.md slice 6).
 */
export type CardTeam = PageTeam | (string & {});
export const teamLabel = (t: PageTeam): string => PAGE_TEAMS.find((x) => x.id === t)!.label;
/** Whose leaders decide a card's places (`mayLead`): the band and the choir are Worship's. */
export const ledBy = (t: CardTeam): string => (t === 'band' || t === 'choir' ? 'worship' : t);

/** Where "back to Schedule" goes: Many weeks (slice 10). */
export const MANY_WEEKS_HREF = '/my/schedule';

/** A real calendar date written yyyy-MM-dd (a malformed one is a 404, never an error page). */
export function isServiceDate(v: string): boolean {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
	if (!m) return false;
	const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
	return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** The path of one date's page, on one view; without one it opens on the order. */
export function servicePath(date: string, tab?: string | null): string {
	return `/my/schedule/${date}${tab ? `?tab=${tab}` : ''}`;
}

/**
 * The path of one date's Order tab, on one service: `?tab=order&service=Traditional`. A link from
 * an old page or an email says which service it means; the tab opens on it.
 */
export function orderPath(date: string, service?: ServiceName | null): string {
	return `/my/schedule/${date}?tab=order${service ? `&service=${service}` : ''}`;
}

/** The order on paper: one service by its key, or every service of the day. */
export const printPath = (date: string, key = ''): string =>
	`/my/schedule/${date}/print${key ? `?service=${encodeURIComponent(key)}` : ''}`;

/** `?service=` words ("Traditional", "trad", "contemporary", "cont") to a service name, else null. */
export function serviceFromParam(raw: string | null | undefined): ServiceName | null {
	const v = (raw ?? '').trim().toLowerCase();
	if (v === 'traditional' || v === 'trad') return 'Traditional';
	if (v === 'contemporary' || v === 'cont') return 'Contemporary';
	return null;
}

// ---------- the parts the page holds ----------

/** Said yes, not answered yet, or a place nobody holds (a "can't" reads as open). */
export type SeatMark = 'yes' | 'wait' | 'open';

export interface PersonSeat {
	/** Unique within a service: a slot key, or `band:<position>:<seat>`. */
	key: string;
	/** The job's words: "Sound", "Keys". */
	job: string;
	/** A first name (see `displayNames`); '' while the place is open. */
	name: string;
	mark: SeatMark;
	/** This seat is the signed-in person's own. */
	you: boolean;
	/** The job's colour word (a semantics tone), for the stripe. */
	tone: string | null;
	/** An optional band seat: never counted while it is open. */
	optional: boolean;
	/** Held through the service's shoot crew, not the rota (the rota's place is empty). */
	crew?: true;
}

export interface TeamCard {
	team: CardTeam;
	label: string;
	seats: PersonSeat[];
	/** Places counted: every seat but an open optional one. */
	total: number;
	filled: number;
	yes: number;
	/** The viewer's own team on this page (opens first on a phone). */
	yours: boolean;
}

export interface ServiceBlock {
	/** The rota row the service sits on (`services.id`): what a leader's write names. */
	rowId: string;
	/** `<row id>:<service id>`, or `<row id>:special`. */
	id: string;
	/** "Contemporary" or a special service's own name. */
	title: string;
	/** The start time in words ("9:00 am"), null for a special service. */
	time: string | null;
	room: string;
	special: boolean;
	cards: TeamCard[];
	total: number;
	filled: number;
	yes: number;
	/** Holds work of the viewer's own team. */
	mine: boolean;
	/** Full, everyone said yes, and not your own team's work today: one line. */
	folded: boolean;
}

export interface EventPeople {
	id: string;
	title: string;
	time: string;
	place: string;
	crew: { job: string; names: string[]; open: number }[];
}

export interface PeoplePart {
	services: ServiceBlock[];
	events: EventPeople[];
	/** Standby and learning (live.follow, never a worship-only or Creative-only person). */
	standby: string;
	learning: string;
	/** Away names and the count, for `rota.read` only; null for everyone else. */
	away: { count: number; names: string[] } | null;
	/** Reasons leaders may read, by the name shown in `away`. Left out for everyone else. */
	awayWhy?: Record<string, string>;
}

export interface YouChip {
	job: string;
	service: string;
	time: string | null;
	answer: 'yes' | 'wait';
	tone: string | null;
	/** Held through the service's shoot crew: no rota row, nothing to answer. */
	crew?: true;
}

export interface ServiceHeader {
	date: string;
	/** "Sunday, December 20". */
	title: string;
	/** The special service's name, else the prep series' title, else ''. */
	line: string;
	prev: string | null;
	next: string | null;
	/** Service dates around this one, oldest first: the dots in the date button's calendar. */
	days: string[];
	you: YouChip[];
	/** Jobs past the two chips: "and 1 more". */
	youMore: number;
	/** Not on this date: the next date the person is on ("You are next on ..."). */
	nextOn: string | null;
	/** On the Roster: the page says it plainly when they have no job here. */
	member: boolean;
	/** A guardian looking at a child's hub: the page says "They", not "You", from the first paint. */
	acting?: true;
}

/** One song under the order's "Songs" reading. Tempo, links, notes and keys need `band.read`. */
export interface OrderSong {
	id: number;
	title: string;
	songKey: string;
	detail: {
		bpm: number | null;
		chartUrl: string;
		recordingUrl: string;
		/** The key the recording is in ('' = not given). */
		origKey: string;
		notes: string;
		/** Each singer's own key, first name only. */
		keys: { first: string; songKey: string; mine: boolean }[];
		/** The viewer's own key ('' = none given). */
		myKey: string;
	} | null;
}

/** A band service's list of songs for the date. */
export interface OrderSetlist {
	key: string;
	/** "Contemporary", "Traditional" or a special service's own name. */
	label: string;
	service: ServiceName | null;
	songs: OrderSong[];
	/** The week's Spotify playlist for that service ('' = none). */
	playlistUrl: string;
}

/** The Order tab: each service's order, cut to what the viewer may read. */
export interface OrderPart {
	/** One for each service on the date, earliest first. */
	views: OrderView[];
	/** Booth cues are in the data: `live.follow` and an AV side. */
	booth: boolean;
	/** The band's songs are under the order (setlists, with keys). */
	songs: boolean;
	setlists: OrderSetlist[];
	/** The order editor (slice 8): `worship.manage`, a date still to come; null for everyone else. */
	editor: OrderEditorData | null;
	/** Charts, lyrics, recordings and links, by the view's key: only services this person may open. */
	music: Record<string, ServiceMusic>;
	/** The latest "Send the music" of each service, for `worship.manage`; empty for everyone else. */
	musicSends: Record<string, MusicSendView>;
	/** Sending the music is switched on (always false for everyone who may not send it). */
	musicOn: boolean;
	/** Changes made after the late hour, by the view's key (order-alerts.ts). */
	late: Record<string, LateChange>;
	/** May read who changed the order and put a version back (`worship.manage`). */
	history: boolean;
}

/** The way to the live page of the date: "Live now" while a run is live, "Go live" for a caller on the day. */
export interface LiveLink {
	href: string;
	words: 'Live now' | 'Go live';
}

/** The live page of one date (`/my/schedule/<date>/live`). */
export const livePath = (date: string): string => `/my/schedule/${date}/live`;

/** What the page's load returns. A later slice's part is null until it lands. */
export interface ServicePageData {
	date: string;
	today: string;
	header: ServiceHeader;
	/** Nothing at all on this date (no service, no event): "No service on this date." */
	empty: boolean;
	back: { href: string; label: string } | null;
	/** Null while the live run is shelved, for anyone who cannot follow it, and off the day. */
	live: LiveLink | null;
	people: PeoplePart | null;
	order: OrderPart | null;
	times: TimesPart | null;
	files: FilesPart | null;
	/** Creative's shoots on the date: null without `shoots.read`. */
	shoots: ShootsPart | null;
	/** The leader part (slice 6): null for anyone who leads nothing here, else it streams in. */
	lead: Promise<LeadPart | null> | null;
	/** The choir's answers for a Sunday, for `choir.manage` only: absent for everyone else, and in a tab
	 *  from before. `lost` when they could not be read. */
	choir?: Promise<ChoirPart | null | 'lost'> | null;
	/** The person's own part for the date (slice 5), streamed: the sheet draws it with {#await}. */
	yours: Promise<YourPart | null>;
	/** May add, copy and change services (`services.edit`, every team's). Absent in a tab from before step 7. */
	mayMake?: boolean;
	/** Leads a team here, so may read the history of people and times. */
	history?: boolean;
}

/** The choir on one date: who can sing, who can't and each member's answer (first name and last initial). */
export interface ChoirPart {
	date: string;
	yes: string[];
	no: string[];
	waiting: number;
	people: {
		key: string;
		label: string;
		answer: 'yes' | 'no' | '';
		own: boolean;
		recordedBy?: string;
		reason?: string;
		suggested?: string;
	}[];
}

/** The views to draw: one whose part the viewer does not have is left out. */
export function tabsFor(
	data: Pick<ServicePageData, 'people' | 'order' | 'times' | 'files' | 'shoots'>
): { id: ServiceTab; label: string }[] {
	return SERVICE_TABS.filter((t) =>
		t.id === 'notes' ? !!data.files?.notes.length : data[t.id] !== null
	).map(({ id, label }) => ({ id, label }));
}

// ---------- counting and folding ----------

/** "3 of 4". */
export const ofWords = (filled: number, total: number): string => `${filled} of ${total}`;

/** "10 of 12 places filled". */
export const placesWords = (filled: number, total: number): string =>
	`${ofWords(filled, total)} place${total === 1 ? '' : 's'} filled`;

/**
 * A team's answers at a glance, in its header: "2 yes" and, when some are filled but unanswered,
 * "2 yes, 1 waiting". A "can't" reads as an open place (`PersonSeat.mark`), so it shows in "needed".
 */
export function tallyWords(yes: number, filled: number): string {
	const waiting = Math.max(0, filled - yes);
	return waiting ? `${yes} yes, ${waiting} waiting` : `${yes} yes`;
}

/** The places of one rota row, every team on its page together. */
export interface PlaceCount {
	open: number;
	total: number;
}

/** "4 places open", "All filled" when every place of every team is, '' when there is none to count. */
export const openWords = (p: PlaceCount | undefined): string =>
	!p?.total ? '' : p.open ? `${plural(p.open, 'place')} open` : 'All filled';

/**
 * The same for a leader of some of the teams: their own first ("1 place open", "All filled"), then
 * the rest ("9 in other teams"). Where nothing of theirs is needed that day, it is the plain count.
 */
export function ownOpenWords(
	all: PlaceCount | undefined,
	own: PlaceCount | undefined
): { own: string; others: string } {
	const others = (all?.open ?? 0) - (own?.open ?? 0);
	if (!own?.total) return { own: openWords(all), others: '' };
	return { own: openWords(own), others: others > 0 ? `${others} in other teams` : '' };
}

/** "1 needed", "2 needed". */
export const neededWords = (n: number): string => `${n} needed`;

/** Counts of a list of seats. An open optional seat is not a place anyone needs. */
export function countSeats(seats: readonly PersonSeat[]) {
	let total = 0;
	let filled = 0;
	let yes = 0;
	for (const s of seats) {
		if (s.mark === 'open' && s.optional) continue;
		total++;
		if (s.mark !== 'open') filled++;
		if (s.mark === 'yes') yes++;
	}
	return { total, filled, yes };
}

/**
 * Whether a service folds to one line: every place filled, everyone said yes, and it is not the
 * viewer's own team's work on the day itself. A service with no places never folds.
 */
export function blockFolded(
	b: Pick<ServiceBlock, 'total' | 'filled' | 'yes' | 'mine'>,
	date: string,
	today: string
): boolean {
	if (b.total === 0 || b.filled < b.total || b.yes < b.total) return false;
	return !(b.mine && date === today);
}

/** "AV Team 4 of 4, Band 5 of 5, Creative 2 of 2". */
export function foldedWords(b: Pick<ServiceBlock, 'cards'>): string {
	return b.cards.map((c) => `${c.label} ${ofWords(c.filled, c.total)}`).join(', ');
}

/**
 * Your teams first, the others after, each group in the fixed order AV, Band, Creative, then any
 * team added in the hub in the order given.
 */
export function orderCards<T extends { team: CardTeam; yours: boolean }>(cards: readonly T[]): T[] {
	const rank = (t: CardTeam) => {
		const at = (PAGE_TEAM_IDS as readonly string[]).indexOf(t);
		return at < 0 ? PAGE_TEAM_IDS.length : at;
	};
	return [...cards].sort(
		(a, b) => Number(b.yours) - Number(a.yours) || rank(a.team) - rank(b.team)
	);
}

/**
 * The teams that are the viewer's own, from their roles and the seats they hold that day. The
 * pastor and anyone on no team have none: every card starts folded on a phone.
 */
export function yourTeams(roles: readonly string[], held: Iterable<CardTeam>): Set<CardTeam> {
	const out = new Set<CardTeam>(held);
	for (const t of addedJobTeams())
		if (roles.includes(`${t}:member`) || roles.includes(`${t}:lead`)) out.add(t);
	for (const r of roles) {
		if (r === 'volunteer' || r === 'coordinator' || r === 'admin' || r === 'av:member')
			out.add('av');
		else if (r === 'worship:member' || r === 'worship:lead') out.add('band');
		else if (r === 'creative:member' || r === 'creative:lead') out.add('creative');
	}
	return out;
}

// ---------- names ----------

/** What a guest with no usable name is called (the same words the band rota uses). */
export const UNKNOWN_NAME = 'Worship team';

/**
 * The words each person is shown by: a first name, and first name and last initial ("Sam K.") for
 * everyone who shares a first name with someone else on the page. Full names never leave. `fullOf`
 * gives the longest name known for a person key ('' when none); anything that looks like an
 * address is "Worship team".
 */
export function displayNames(
	people: Iterable<string>,
	fullOf: (person: string) => string
): Map<string, string> {
	const words = (p: string) => {
		const full = fullOf(p).trim();
		return !full || full.includes('@') ? [] : full.split(/\s+/);
	};
	const distinct = [...new Set([...people].filter(Boolean))];
	const firsts = new Map<string, string[]>();
	for (const p of distinct) {
		const w = words(p);
		if (!w.length) continue;
		const k = w[0].toLowerCase();
		firsts.set(k, [...(firsts.get(k) ?? []), p]);
	}
	const out = new Map<string, string>();
	for (const p of distinct) {
		const w = words(p);
		if (!w.length) {
			out.set(p, UNKNOWN_NAME);
			continue;
		}
		const same = firsts.get(w[0].toLowerCase()) ?? [];
		out.set(
			p,
			same.length > 1 && w.length > 1 ? `${w[0]} ${w[w.length - 1][0].toUpperCase()}.` : w[0]
		);
	}
	return out;
}

// ---------- the header's words ----------

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

/** "Sunday, December 20". */
export function dayTitle(date: string): string {
	const [y, m, d] = date.split('-').map(Number);
	const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
	return `${DAYS[dow]}, ${MONTHS[m - 1]} ${d}`;
}

/** The clock time a special service's own name holds ("Christmas Eve, late service at 11:00 pm"). */
export const clockIn = (words: string): string | undefined =>
	/\d{1,2}(:\d\d)? ?[ap]m\b/i.exec(words)?.[0];

/** "December 20", for "You are next on ...". */
export function dayShort(date: string): string {
	const [, m, d] = date.split('-').map(Number);
	return `${MONTHS[m - 1]} ${d}`;
}

/** The answer in words, on the chip and in the sheet. */
export const answerWords = (a: YouChip['answer']): string =>
	a === 'yes' ? 'Yes' : 'Not answered yet';
