// What a leader sees added to the service page (docs/SERVICE-PAGE-PLAN.md section 5, slice 6).
// The shared, pure side: the types the streamed leader part fills and the People tab draws, who
// leads which team, how candidates are ranked and worded, how a suggestion is shared out, and the
// fixed words of a nudge and an Undo. Nothing here reads a table.
import { can, type AnyRole, type LeaderTeam } from '#lib/capabilities.js';
import type { CardTeam, PageTeam } from '#lib/service-page.js';
import { PAGE_TEAMS } from '#lib/service-page.js';
import { bandTypeOf } from '#lib/band.js';
import { parseSlot } from '#lib/slots.js';
import type { RecordInfo } from '#lib/recorded.js';
import { eachService } from '#lib/teams.js';

/** A person who could take a place, with the words that say why they are on the list. */
export interface LeadCandidate {
	/** Rota name (AV, Creative) or band key. Full rota names go only to a leader of that team. */
	name: string;
	/** What to show: the rota name, or a first name and initial for a guest. */
	label: string;
	/** Short facts: "Trained", "Standby", "Last on Dec 6". */
	why: string[];
	/** The last Sunday they served before today, for the ordering. */
	lastServed: string | null;
	/** Still learning the job: ask them with someone trained beside them. */
	learning: boolean;
	/** The team's neutral warnings (band): never blocks. */
	warnings: string[];
}

/** Someone on the team who is not suggested, with the reason in words. */
export interface LeadOther {
	name: string;
	label: string;
	why: string;
}

/** An ask already open on a place (AV and Creative). */
export interface LeadAsk {
	id: string;
	asked: string;
	status: string;
}

export interface LeadSeat {
	/** `<row id>|<seat key>`, the key `PeopleTab` looks a seat up by. */
	key: string;
	/** AV, Creative or the band; or the key of a team added in the hub (`own`). */
	team: CardTeam;
	/** A place of a team added in the hub: filled, changed and left open, never asked about. */
	own?: boolean;
	rowId: string;
	/** The rota slot (AV, Creative). */
	slot: string | null;
	/** A band seat's address and the version the page saw. */
	band: { serviceKey: string; positionId: string; seat: number; version: number } | null;
	/** Who holds it now ('' open): the full rota name, for this leader only. */
	person: string;
	candidates: LeadCandidate[];
	/** The rest of the team a leader may still choose, each with why they are not suggested. */
	others: LeadOther[];
	/** Who can't go on this place at all: nobody has started training them for its job. */
	untrained?: string[];
	/** Why whoever is on it is worth a second look ("Not trained yet"). This team's leader only. */
	check?: string[];
	ask: LeadAsk | null;
	/** The name the suggestion sheet starts with ('' when nobody fits). */
	pick: string;
	/** Who said they can't take it, while nobody else has ('' nobody). For this team's leader only. */
	saidNo: string;
	/** An empty Photo or Video place whose job someone holds on the service's shoot: their first name. */
	onShoot?: string;
	/** The rota name an answer is recorded for: who is on it, or who said no to it. */
	answers?: string;
	/** Writing down that person's answer (recorded-answers.ts). */
	record?: RecordInfo;
}

/** The team menu's facts for one team on one service row. */
export interface LeadCard {
	/** `<row id>|<team>`. */
	key: string;
	team: PageTeam;
	rowId: string;
	/** People with a place who have not said yes or no. Kept for a page opened before 2027-01-02: the
	 *  card counts the names it shows. */
	unanswered: number;
	/** When somebody of it was last reminded today ("9:40 am"), or null. */
	nudgedAt: string | null;
	/** Who of them was reminded today, and when, by the name their place holds. */
	reminded: Record<string, string>;
	/** Rota names of the people on (for the message box), in seat order. */
	names: string[];
	/** The team's own chat room ('' when the viewer may not post). */
	room: string;
	/** Open places that have someone to suggest. */
	suggestions: number;
}

export interface LeadPart {
	/** The teams this person leads on this page. */
	teams: PageTeam[];
	seats: Record<string, LeadSeat>;
	cards: Record<string, LeadCard>;
	/** Jobs a date does not have yet, by `<row id>|<team>`: what "Add a job" offers. */
	add: Record<string, AddJob[]>;
}

/** A job on one part of a date: a service's key or `day`, or a band service and its position. */
export interface JobPlace {
	part: string;
	job: string;
}

export interface AddJob extends JobPlace {
	label: string;
}

/** Most places one job may have on a service. */
export const NEED_MAX = 9;

/** The job a place belongs to, as `?/needed` names it. */
export function placeOf(seat: Pick<LeadSeat, 'slot' | 'band'>): JobPlace | null {
	if (seat.band) return { part: seat.band.serviceKey, job: seat.band.positionId };
	const s = seat.slot ? parseSlot(seat.slot) : null;
	return s ? { part: s.part, job: s.job } : null;
}

/**
 * Whether how many are needed can be changed for one date. The band's number has a date of its own
 * only on a Sunday service; a special service's band is one number for all of them (Rota setup).
 */
export function canStep(seat: Pick<LeadSeat, 'slot' | 'band'>, date: string): boolean {
	if (!seat.band) return !!seat.slot;
	return bandTypeOf(seat.band.serviceKey) !== 'special' && isSunday(date);
}

const isSunday = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00Z`).getUTCDay() === 0;

/** What a changed number says: "One more needed.", "3 fewer needed." */
export const stepWords = (by: number): string =>
	`${Math.abs(by) === 1 ? 'One' : Math.abs(by)} ${by > 0 ? 'more' : 'fewer'} needed.`;

/**
 * How low the number of places can go: a held one is never taken away. The band's are numbered and
 * go from the last one down, so its number is that of the highest one held.
 */
export function fewestOf(seats: readonly LeadSeat[]): number {
	const held = seats.filter((s) => s.person);
	return seats[0]?.band ? Math.max(0, ...held.map((s) => s.band!.seat)) : held.length;
}

/** One open place in the suggestion sheet: the seat and its words ("Camera, Contemporary"). */
export interface SuggestRow {
	seat: LeadSeat;
	words: string;
}

/** What Undo needs to put each place back (AV and Creative: the person just put on). */
export interface PutOn {
	team: CardTeam;
	rowId: string;
	slot: string;
	person: string;
	band?: { serviceKey: string; positionId: string; seat: number };
}

// ---------- the same people all day ----------

/** The seats of the same job at the day's other services, open, for a team that keeps its people all day. */
export function otherServiceSeats(
	all: Readonly<Record<string, LeadSeat>>,
	seats: readonly LeadSeat[]
): LeadSeat[] {
	const [s] = seats;
	const at = s && placeOf(s);
	// Someone being changed for someone else is one place's business, never the whole day's.
	if (!at || at.part === 'day' || eachService(s.team) || seats.some((x) => x.person)) return [];
	return Object.values(all).filter((x) => {
		const p = placeOf(x);
		return (
			x.rowId === s.rowId &&
			x.team === s.team &&
			!x.person &&
			!!p &&
			p.part !== 'day' &&
			p.part !== at.part &&
			p.job === at.job
		);
	});
}

/**
 * Who goes on at the other services too: each person once a service, on the first open place, and
 * only where they are on that service's own list of people who are free and trained.
 */
export function followPicks(
	others: readonly LeadSeat[],
	people: readonly string[]
): { seat: LeadSeat; person: string }[] {
	const out: { seat: LeadSeat; person: string }[] = [];
	const parts = [...new Set(others.map((s) => placeOf(s)!.part))];
	for (const part of parts) {
		const left = others.filter((s) => placeOf(s)!.part === part);
		for (const person of people) {
			const i = left.findIndex((s) => s.candidates.some((c) => c.name === person));
			if (i >= 0) out.push({ seat: left.splice(i, 1)[0], person });
		}
	}
	return out;
}

// ---------- who leads what ----------

const LEAD_OF: Record<PageTeam, LeaderTeam | 'band'> = {
	av: 'av',
	creative: 'creative',
	band: 'band'
};

/**
 * The teams this person may change on the page. AV and Creative need `rota.edit` for that team, the
 * band `band.manage` with the band rota switched on. A guardian looking at a child's hub leads
 * nothing (`can` already refuses the acting role). Hiding a button is never the check: every action
 * asks again on the server.
 */
export function leadTeams(roles: readonly AnyRole[], bandOn: boolean): PageTeam[] {
	return PAGE_TEAMS.filter((t) => {
		const lead = LEAD_OF[t.id];
		if (lead === 'band') return bandOn && can(roles, 'band.manage');
		return can(roles, 'rota.edit', lead);
	}).map((t) => t.id);
}

/** The chat room of a team (`teamRoomId`): AV and Creative by their names, the band is Worship. */
export const ROOM_OF: Record<PageTeam, string> = {
	av: 'team:av',
	creative: 'team:creative',
	band: 'team:worship'
};

// ---------- ranking and words ----------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 6". */
export function shortDate(date: string): string {
	const [, m, d] = date.slice(0, 10).split('-').map(Number);
	return `${MONTHS[m - 1]} ${d}`;
}

/** "Last on Dec 6", or "Not served lately". */
export const lastWords = (last: string | null): string =>
	last ? `Last on ${shortDate(last)}` : 'Not served lately';

/**
 * Longest since they last served first (a person never seen first of all), then the fill list's own
 * order. Trained people stay ahead of those still learning, as the fill list already puts them.
 */
export function rankCandidates<T extends { lastServed: string | null; learning: boolean }>(
	list: readonly T[]
): T[] {
	return list
		.map((c, i) => ({ c, i }))
		.sort(
			(a, b) =>
				Number(a.c.learning) - Number(b.c.learning) ||
				(a.c.lastServed ?? '').localeCompare(b.c.lastServed ?? '') ||
				a.i - b.i
		)
		.map((x) => x.c);
}

/**
 * Share suggestions out so one person is not suggested twice on a service row. `taken` is the names
 * already placed that day; each seat takes its first candidate not yet taken. A seat that already
 * has a preferred pick (the draft helper's) keeps it when it is still free.
 */
export function sharePicks(
	seats: readonly {
		key: string;
		rowId: string;
		candidates: readonly { name: string }[];
		prefer?: string;
	}[],
	taken: ReadonlyMap<string, ReadonlySet<string>> = new Map()
): Map<string, string> {
	const used = new Map<string, Set<string>>();
	const out = new Map<string, string>();
	const usedOf = (row: string) => {
		let s = used.get(row);
		if (!s) used.set(row, (s = new Set(taken.get(row) ?? [])));
		return s;
	};
	for (const s of seats) {
		const set = usedOf(s.rowId);
		const pick =
			s.prefer && !set.has(s.prefer) && s.candidates.some((c) => c.name === s.prefer)
				? s.prefer
				: s.candidates.find((c) => !set.has(c.name))?.name;
		if (!pick) continue;
		set.add(pick);
		out.set(s.key, pick);
	}
	return out;
}

/** "Put on 2 people". */
export const putOnWords = (n: number): string => `Put on ${n} ${n === 1 ? 'person' : 'people'}`;

/** In the team's menu: "Remind people who have not answered (3)". */
export const nudgeWords = (n: number): string => `Remind people who have not answered (${n})`;

/** Somebody who has not answered, as the list a leader reminds from shows them. */
export interface RemindRow {
	/** The name their place holds (a band key for the band): what `?/nudge` takes. */
	name: string;
	label: string;
	/** What they are down for that day: "Camera, Contemporary". */
	jobs: string[];
	/** When they were reminded today ('' not yet). */
	at: string;
}

const peopleWords = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** The button under that list: "Remind 3 people". */
export const remindWords = (names: readonly string[]): string =>
	`Remind ${names.length === 1 ? names[0] : peopleWords(names.length)}`;

/** What they get and how it reaches them, read before the press. */
export const hearWords = (day: string, name = ''): string =>
	`${name ? `${name} gets` : 'They get'} "Can you be there on ${day}?" in For you, and a notice on their phone if they turned that on. No email.`;

/** What the message says after it: one person by name, several by number. */
export const remindedWords = (n: number, name = ''): string =>
	n === 0 ? `${name || 'Everyone'} has answered already.` : `Reminded ${name || peopleWords(n)}.`;

/** "Suggest people (2 open)". */
export const suggestWords = (n: number): string => `Suggest people (${n} open)`;

/** What the hub answers: "Reminded 3 people. Each has a Can you be there? note in For you." */
export const nudgedWords = (n: number): string =>
	n === 0
		? remindedWords(0)
		: `${remindedWords(n)} Each has a "Can you be there?" note in For you.`;

/** The refusal when they were reminded already today. */
export const askedTodayWords = (at: string): string =>
	`Already reminded today${at ? `, at ${at}` : ''}. People can be reminded once a day.`;

/** The banner after a suggestion is put on: it stays until the leader leaves the page. */
export const bannerWords = (n: number, team: string): string => `${putOnWords(n)}, ${team}.`;

/** The first words in the message box: the date and who is on, nothing sent. */
export function messageWords(input: {
	team: string;
	day: string;
	names: readonly string[];
}): string {
	const names = input.names.filter(Boolean);
	const on = names.length ? ` On: ${names.join(', ')}.` : '';
	return `${input.team}, ${input.day}.${on} `;
}

/** An Undo that met a newer change: who is there now, in words. */
export const undoStopWords = (now: string): string =>
	now ? `${now} is on it now, so the rest was left as it is.` : 'Someone changed that just now.';
