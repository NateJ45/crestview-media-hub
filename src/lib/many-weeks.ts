// Many weeks (docs/REFERENCE.md "Many weeks"): dates across, the order and the teams down. The
// shared, pure side: what one span of dates holds and how its rows are worked out. Everything is
// keyed by a rota row and a service (`<row id>:<service>`), never by a date, so two special services
// on one day are two columns.
import type { OpenJob } from './server/slot-offers.js';
import { parseSlot } from './slots.js';
import { dayTitle, orderCards, type CardTeam, type PersonSeat } from './service-page.js';

/** Where the order in a column came from; `draft` only ever reaches someone who plans orders. */
export type WeekOrderFrom = 'shown' | 'draft' | 'document' | 'plan' | 'usual' | 'none';

export interface WeekOrder {
	from: WeekOrderFrom;
	items: { title: string; song: boolean; key: string }[];
}

export interface WeekTeam {
	team: CardTeam;
	label: string;
	yours: boolean;
	filled: number;
	total: number;
	seats: PersonSeat[];
}

export interface WeekService {
	/** `<row id>:<service>`: a column's one key. */
	id: string;
	rowId: string;
	/** The service's id, or `special`. */
	service: string;
	title: string;
	/** "9:00 am", or '' when it has none. */
	time: string;
	teams: WeekTeam[];
	/** Places still needed (an open optional one is not). */
	open: number;
	order: WeekOrder;
}

export interface WeekDate {
	/** yyyy-MM-dd. */
	date: string;
	/** The day has gone: nothing is needed and nothing is filled. */
	past: boolean;
	/** Earliest first; the services of one rota row stay together. */
	services: WeekService[];
	standby: string;
	learning: string;
	/** Who is away, with reasons this viewer may read; '' for anyone who may not see days away. */
	away: string;
}

export interface WeeksData {
	dates: WeekDate[];
	/** There are service days before the first one, and after the last. */
	earlier: boolean;
	later: boolean;
	/** Teams this person may fill places for. */
	leads: CardTeam[];
	/** Open places on these days that they may take themselves ("I'll do it"). */
	offers?: OpenJob[];
}

/** How many service days open first, and how many each press adds. */
export const WEEKS_STEP = 8;

export interface WeekRowTeam {
	team: CardTeam;
	label: string;
	yours: boolean;
	jobs: string[];
}

/**
 * The teams and jobs any of these dates has: the viewer's own teams first, then the usual order. The
 * fullest service sets the order of the jobs, so the rows stay put when more dates come.
 */
export function rowsOf(dates: readonly WeekDate[]): WeekRowTeam[] {
	const by = new Map<CardTeam, WeekRowTeam>();
	const teams = dates.flatMap((d) => d.services.flatMap((s) => s.teams));
	for (const t of teams.sort((a, b) => b.seats.length - a.seats.length)) {
		let row = by.get(t.team);
		if (!row) by.set(t.team, (row = { team: t.team, label: t.label, yours: false, jobs: [] }));
		row.yours ||= t.yours;
		for (const x of t.seats) if (!row.jobs.includes(x.job)) row.jobs.push(x.job);
	}
	return orderCards([...by.values()]);
}

export interface WeekCell {
	service: WeekService;
	/** Columns it covers: a job for the whole day (Photo) spans the services of its row. */
	span: number;
	on: PersonSeat[];
	open: PersonSeat[];
	optional: PersonSeat[];
}

const wholeDay = (s: PersonSeat) => parseSlot(s.key)?.part === 'day';

/**
 * One job across one date (every job of the team without one): a cell for each service, or one over
 * a rota row's services when all of it is for the whole day.
 */
export function cellsOf(d: WeekDate, team: CardTeam, job?: string): WeekCell[] {
	const seatsOn = (s: WeekService) =>
		s.teams.find((t) => t.team === team)?.seats.filter((x) => !job || x.job === job) ?? [];
	const out: WeekCell[] = [];
	for (let i = 0; i < d.services.length;) {
		const s = d.services[i];
		let end = i;
		while (end < d.services.length && d.services[end].rowId === s.rowId) end++;
		const group = d.services.slice(i, end);
		const all = group.flatMap(seatsOn);
		const whole = all.length > 0 && all.every(wholeDay);
		for (const [seats, service, span] of whole
			? [[all, s, group.length] as const]
			: group.map((g) => [seatsOn(g), g, 1] as const))
			out.push({
				service,
				span,
				on: seats.filter((x) => x.mark !== 'open'),
				open: seats.filter((x) => x.mark === 'open' && !x.optional),
				optional: seats.filter((x) => x.mark === 'open' && x.optional)
			});
		i = end;
	}
	return out;
}

export const ORDER_WORDS: Record<WeekOrderFrom, string> = {
	shown: 'Order',
	draft: 'Draft, not shown yet',
	document: 'From the document',
	plan: 'From the plan',
	usual: 'Usual order',
	none: 'No order yet'
};

/** "Contemporary, 9:00 am". */
export const columnWords = (s: Pick<WeekService, 'title' | 'time'>): string =>
	s.time ? `${s.title}, ${s.time}` : s.title;

/** "3 of 4 filled", for a team on a service or a day; '' where it has no place to count. */
export function filledWords(c: WeekCell): string {
	const total = c.on.length + c.open.length;
	return total ? `${c.on.length} of ${total} filled` : '';
}

/** "Sound, Contemporary, 9:00 am, Sunday 20 December": what a button in the grid is about. */
export const cellWords = (job: string, s: Pick<WeekService, 'title' | 'time'>, date: string) =>
	`${job}, ${columnWords(s)}, ${dayTitle(date)}`;
