// Shoot day on home (docs/SHOOT-DAY-PLAN.md part 6, DESIGN.md "Shoot day on home"): anyone holding
// a live claim on a shoot today, or tomorrow once it is 5pm, gets one lead card with where to be,
// the shot list and the tricky bits, on any day of the week, with or without a rota service.
// Pure: the server reads the rows (the shoot-day read, retired with the module home) and hands them in; nothing
// here compares a time anywhere else. First names only; nothing red; the words are calm facts.
import type { ShootLearning } from '#lib/shoot-learning.js';
import type { SituationKey } from '#lib/shot-list.js';

/** soon: in the next three days, to get ready for. eve: tomorrow's shoot after 5pm. day: today until its end. after: today once it has ended. */
export type ShootDayState = 'soon' | 'eve' | 'day' | 'after';

/** The eve card starts at 5pm (minutes after midnight). */
export const EVE_FROM = 17 * 60;
/** How many days ahead the card comes up: the same day the first reminder goes out. */
export const SOON_DAYS = 3;
/** How long before the start people should be there. */
export const ARRIVE_EARLY = 15;
/** A shoot with no end time is treated as lasting this long. */
export const DEFAULT_LENGTH = 180;

/** The things to do the evening before: plain, one line each. */
export const EVE_REMINDERS: readonly string[] = [
	'Charge your batteries, and pack a spare',
	'Empty or format your card so there is room',
	'Read the shot list and your field card',
	'Check where you will stand'
];

/** One shoot the person holds a live spot on, as the server reads it. */
export interface ShootDayRow {
	id: string;
	title: string;
	date: string;
	/** "HH:MM". */
	start: string;
	endTime: string | null;
	place: string;
	brief: string;
	situations: SituationKey[];
	uploadBy: string | null;
	/** The person's own job on it. */
	job: 'photo' | 'video';
	/** The person said their pictures are up. */
	uploaded: boolean;
}

/** What the card draws: the row, the crew (first names), the shared ticks and the clock. */
export interface ShootDayData extends ShootDayRow {
	state: ShootDayState;
	/** The start minus 15 minutes, "HH:MM". */
	arriveBy: string;
	/** Everyone else on it, first names and jobs. */
	crew: { name: string; job: 'photo' | 'video' }[];
	/** The cheat sheets and Academy pages that fit this shoot. */
	learning: ShootLearning;
	/** Shot key to the first name who got it and whether it was the viewer. */
	ticks: Record<string, { who: string; mine: boolean }>;
	/** The church clock when it was read, "HH:MM": lights the section that fits it. */
	at: string;
	/** The church's today. */
	today: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function minutesOf(t: string): number {
	const [h, m] = t.split(':').map(Number);
	return (h || 0) * 60 + (m || 0);
}

export const hhmm = (minutes: number): string =>
	`${pad(Math.floor((((minutes % 1440) + 1440) % 1440) / 60))}:${pad(((minutes % 60) + 60) % 60)}`;

/** The start minus 15 minutes. */
export const arriveByOf = (start: string): string => hhmm(minutesOf(start) - ARRIVE_EARLY);

/** Whole days from one date to another. */
const daysTo = (from: string, to: string): number =>
	Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * Which part of a shoot day a shoot is in at the church clock, or null when it is not on the
 * card (over, or more than three days off).
 */
export function shootDayState(
	s: Pick<ShootDayRow, 'date' | 'start' | 'endTime'>,
	clock: { date: string; minutes: number }
): ShootDayState | null {
	if (s.date === clock.date) {
		const end = s.endTime ? minutesOf(s.endTime) : minutesOf(s.start) + DEFAULT_LENGTH;
		return clock.minutes >= end ? 'after' : 'day';
	}
	const days = daysTo(clock.date, s.date);
	if (days === 1 && clock.minutes >= EVE_FROM) return 'eve';
	return days > 0 && days <= SOON_DAYS ? 'soon' : null;
}

const RANK: Record<ShootDayState, number> = { day: 0, eve: 1, after: 2, soon: 3 };

/**
 * The one shoot the card is about: one on now, else tomorrow's, else one that just ended; the
 * earliest first. Null when nothing is on the card.
 */
export function pickShootDay(
	rows: readonly ShootDayRow[],
	clock: { date: string; minutes: number }
): { row: ShootDayRow; state: ShootDayState } | null {
	const placed = rows.flatMap((row) => {
		const state = shootDayState(row, clock);
		return state ? [{ row, state }] : [];
	});
	placed.sort(
		(a, b) =>
			RANK[a.state] - RANK[b.state] ||
			a.row.date.localeCompare(b.row.date) ||
			a.row.start.localeCompare(b.row.start)
	);
	return placed[0] ?? null;
}

/** The home module's own view: the day's data and whether Sunday mode carries it instead. */
export function shootDayWords(state: ShootDayState): {
	label: string;
	title: (t: string) => string;
} {
	switch (state) {
		case 'soon':
			return { label: 'Coming up', title: (t) => t };
		case 'eve':
			return { label: 'Tomorrow', title: (t) => `Tomorrow: ${t}` };
		case 'day':
			return { label: 'Shoot today', title: (t) => t };
		case 'after':
			return { label: 'Shoot finished', title: (t) => t };
	}
}

/**
 * Sunday mode carries the shoot (it joins the person's station) instead of the home drawing a
 * second lead, whenever the person has a station for the day and it is a phase Sunday mode draws
 * before the service is over.
 */
export function carriedBySunday(
	sunday: { jobs: readonly unknown[] } | null | undefined,
	phase: 'none' | 'eve' | 'arrive' | 'during' | 'after' | undefined
): boolean {
	return !!sunday?.jobs.length && (phase === 'eve' || phase === 'arrive' || phase === 'during');
}
