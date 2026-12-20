// A service's title, clearing it and deleting it (docs/REFERENCE.md "Title, clear and delete"): what
// the panels are given, and the pure parts the rota mirror and the notices need.
import type { DateChange } from './catalog.js';
import { NOT_NEEDED, type Service } from './rota-types.js';
import { splitNote } from './service-change.js';

export type ClearPart = 'order' | 'people' | 'times';
export const CLEAR_PARTS: readonly ClearPart[] = ['order', 'people', 'times'];
export const TITLE_MAX = 40;

/** One team's people on a service. Names only for a leader of that team. */
export interface ActTeam {
	team: string;
	name: string;
	count: number;
	/** How many of them have said yes. */
	yes: number;
	people: string[];
	/** This leader may take them off. */
	mine: boolean;
}

/** One service of a date, as the three panels open it. */
export interface ActService {
	/** `<row id>|<service>`. */
	key: string;
	name: string;
	title: string;
	/** Why it can't be cleared or deleted; '' when it can. */
	blocked: string;
	order: { items: number; shown: boolean } | null;
	mayOrder: boolean;
	files: number;
	teams: ActTeam[];
	/** Times and places set for this date alone, in words, that a clear puts back. */
	times: string[];
	/** The only service left on its date. */
	last: boolean;
	/** What was read; a save with another one is refused. */
	stamp: string;
}

export interface DeletedService {
	id: number;
	date: string;
	name: string;
	by: string;
	at: string;
}

export interface ActData {
	services: ActService[];
	deleted: DeletedService[];
}

/** A title as it is kept, or why it can't be: no comma, since a special service's time follows one. */
export function cleanTitle(raw: string): { title: string } | { problem: string } {
	const title = raw.replace(/\s+/g, ' ').trim();
	if (title.length > TITLE_MAX) return { problem: `A title is at most ${TITLE_MAX} characters.` };
	if (title.includes(',')) return { problem: 'A title with no comma, please.' };
	return { title };
}

/** Both numbers in words: "3 people, 2 have said yes". */
export function teamWords(t: Pick<ActTeam, 'count' | 'yes'>): string {
	const n = t.count === 1 ? '1 person' : `${t.count} people`;
	if (!t.yes) return n;
	return `${n}, ${t.yes} ${t.yes === 1 ? 'has' : 'have'} said yes`;
}

/**
 * Special services under their titles ("Lessons and Carols, 7:00 pm"), in the mirror only: the
 * stored words stay, since a yearly service is matched by them. The draft has no row ids, so its
 * rows are matched by date and words, as everything about it is.
 */
export function withTitles<T extends Pick<Service, 'id' | 'date' | 'special' | 'note'>>(
	services: T[],
	draft: T[],
	dated: readonly DateChange[]
): void {
	const titles = new Map(
		dated.filter((x) => x.field === 'title').map((x) => [x.type as string, x.value])
	);
	if (!titles.size) return;
	const said = new Map<string, string>();
	for (const s of services) {
		const title = s.special && titles.get(s.id);
		if (!title) continue;
		const { time } = splitNote(s.note);
		const words = time ? `${title}, ${time}` : title;
		said.set(`${s.date}|${s.note}`, words);
		s.note = words;
	}
	for (const d of draft) if (d.special) d.note = said.get(`${d.date}|${d.note}`) ?? d.note;
}

/** What one clear or delete did to the rota, for `quietBefore`. */
export interface QuietAct {
	kind: 'clear' | 'delete';
	serviceId: string;
	undone: boolean;
	/** Place (or `standby`, `learning`) and who was on it. */
	seats: [string, string][];
}

/**
 * The rota as it was, with what these clears, deletes and their undos changed already in it, so
 * nobody is told of them. Only an exact match counts: any other change is still news.
 */
export function quietBefore(
	before: readonly Service[],
	after: readonly Service[],
	acts: readonly QuietAct[]
): Service[] {
	if (!acts.length) return [...before];
	const was = new Map(before.map((s) => [s.id, s]));
	const is = new Map(after.map((s) => [s.id, s]));
	const own = new Set<string>();
	for (const a of acts) {
		const now = is.get(a.serviceId);
		const had = was.get(a.serviceId);
		if (!now || !had) {
			// The whole date went, or came back.
			if (a.kind === 'delete' && !now && !a.undone) was.delete(a.serviceId);
			if (a.kind === 'delete' && now && a.undone) was.set(a.serviceId, now);
			continue;
		}
		if (!own.has(had.id)) {
			was.set(had.id, { ...had, slots: { ...had.slots } });
			own.add(had.id);
		}
		const s = was.get(had.id)!;
		for (const [seat, person] of a.seats) {
			const x = seatOf(s, seat);
			const y = seatOf(now, seat);
			const off = (v: string) => !v || v === NOT_NEEDED;
			if (a.undone ? off(x) && y === person : x === person && off(y)) putSeat(s, seat, y);
		}
	}
	return [...was.values()];
}
type Seats = Record<string, string | undefined>;
const wide = (seat: string): seat is 'standby' | 'learning' =>
	seat === 'standby' || seat === 'learning';
const seatOf = (s: Service, seat: string) =>
	(wide(seat) ? s[seat] : (s.slots as Seats)[seat]) ?? '';
function putSeat(s: Service, seat: string, v: string) {
	if (wide(seat)) s[seat] = v;
	else (s.slots as Seats)[seat] = v;
}
