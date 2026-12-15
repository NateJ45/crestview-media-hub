// "Coming up" on For you: the person's own Sundays, the meetings meant for them and the shoots
// they hold a spot on, in one list by day (grouped under day headings, src/lib/day-groups.ts).
// Pure. Each kind knows where it opens; a meeting opens in the inbox pane, so it has no href.
import { TEAM_LABELS } from '#lib/teams.js';
import type { SeatTeam } from '#lib/team-pick.js';
import { serviceName } from './catalog.js';
import type { RsvpAnswer } from './meetings.js';
import { slotTeam } from './rota-teams.js';

export type ComingKind = 'sunday' | 'meeting' | 'shoot';

export interface ComingItem {
	kind: ComingKind;
	key: string;
	date: string;
	title: string;
	/** The line under the title: the time, the place, your jobs. */
	meta: string;
	/** Meetings only: the slug, and what the person answered. */
	slug?: string;
	answer?: RsvpAnswer | null;
	/** Sundays and shoots: where the row goes. */
	href?: string;
	/** Sundays: whose Sunday it is (flow audit package 5), so someone on two teams sees both. */
	team?: SundayTeam;
	/** Sundays: a seat or job still waiting for the person's answer. */
	toAnswer?: boolean;
}

export type SundayTeam = 'av' | 'creative' | 'worship';

/** The words a team's Sunday wears beside its colour (the workspace names, semantics.ts). */
export const SUNDAY_TEAM_WORDS: Record<SundayTeam, string> = {
	av: 'AV Team',
	creative: 'Creative',
	worship: 'Worship'
};

/** A Sunday on the AV or Creative rota: its date, the slots held and the job names for them. */
export interface RotaSundayIn {
	date: string;
	jobs: { slot: string; role: string }[];
	/** The person said "I'll be there" for these jobs. */
	confirmed?: boolean;
}

/** A band seat (band-member.ts mySundays), reduced to what the list needs. */
export interface BandSeatIn {
	date: string;
	serviceKey: string;
	/** The service's name ("Traditional"). */
	name: string;
	/** The position's name ("Keys"). */
	position: string;
	confirmed: boolean;
	declined: boolean;
}

const SUNDAY_TITLES: Record<SundayTeam, string> = {
	av: 'Your AV Sunday',
	creative: 'Your Creative Sunday',
	worship: 'Your band Sunday'
};

const TEAM_ORDER: Record<SundayTeam, number> = { av: 0, creative: 1, worship: 2 };
const known = (team: SeatTeam): team is SundayTeam => Object.hasOwn(TEAM_ORDER, team);
const rank = (i: ComingItem) => (i.team ? TEAM_ORDER[i.team] : 3);

/**
 * One row per team per Sunday: the person's AV jobs, their Photo or Video job and their band
 * seats side by side (flow audit package 5). A band seat they said they can't make leaves the
 * list; one not yet answered is `toAnswer`, like an AV Sunday with no "I'll be there" yet.
 */
export function teamSundays(
	rota: RotaSundayIn[],
	band: BandSeatIn[],
	href: Record<SundayTeam, string>
): ComingItem[] {
	const rows = new Map<string, ComingItem>();
	// A team added in the hub has its own row, with its own name and no team badge.
	const add = (team: SeatTeam, date: string, what: string, toAnswer: boolean) => {
		const key = `sunday:${team}:${date}`;
		const at = rows.get(key);
		if (at) {
			if (!at.meta.split(', ').includes(what)) at.meta = `${at.meta}, ${what}`;
			at.toAnswer = at.toAnswer || toAnswer;
			return;
		}
		rows.set(key, {
			kind: 'sunday',
			key,
			date,
			title: known(team) ? SUNDAY_TITLES[team] : `Your ${TEAM_LABELS[team] ?? 'team'} Sunday`,
			meta: what,
			href: href[known(team) ? team : 'av'],
			...(known(team) ? { team } : {}),
			toAnswer
		});
	};
	for (const r of rota) for (const j of r.jobs) add(slotTeam(j.slot), r.date, j.role, !r.confirmed);
	for (const b of band) if (!b.declined) add('worship', b.date, b.position, !b.confirmed);
	return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date) || rank(a) - rank(b));
}

const ORDER: Record<ComingKind, number> = { sunday: 0, meeting: 1, shoot: 2 };
export const COMING_LIMIT = 6;

/** By day, then Sundays before meetings before shoots; the first few only. */
export function mergeComing(items: ComingItem[], limit = COMING_LIMIT): ComingItem[] {
	return [...items]
		.sort((a, b) => a.date.localeCompare(b.date) || ORDER[a.kind] - ORDER[b.kind])
		.slice(0, limit);
}

/** One band Sunday on "Your next Sundays": the day's services and seats, and whether to answer. */
export interface BandDay {
	key: string;
	date: string;
	/** "Traditional" or "Traditional and Contemporary". */
	services: string;
	/** "Keys, Vocals". */
	seats: string;
	toAnswer: boolean;
}

const and = (xs: string[]) =>
	xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/** The person's band seats, one row a day; a seat they can't make is left out (it is handed back). */
export function bandDays(band: BandSeatIn[]): BandDay[] {
	const days = new Map<string, { names: string[]; seats: string[]; toAnswer: boolean }>();
	for (const b of band) {
		if (b.declined) continue;
		const d = days.get(b.date) ?? { names: [], seats: [], toAnswer: false };
		if (!d.names.includes(b.name)) d.names.push(b.name);
		if (!d.seats.includes(b.position)) d.seats.push(b.position);
		d.toAnswer ||= !b.confirmed;
		days.set(b.date, d);
	}
	return [...days.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([date, d]) => ({
			key: `band:${date}`,
			date,
			services: and(d.names.map(serviceName)),
			seats: d.seats.join(', '),
			toAnswer: d.toAnswer
		}));
}
