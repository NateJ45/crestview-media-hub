// Faith, automatically (docs/CHAT-NEXT-PLAN.md section 6): which public-domain text belongs to a
// day. Pure and deterministic, so the same date gives the same reading to everyone and nobody
// writes anything. The texts live in D1 `documents` (kind `faith`, see ./texts.ts); these
// functions only pick. Nothing here counts days missed: a reading is for today, never a debt.
import { addDays, daysFrom, sundayOnOrBefore, yearDay } from '#lib/church-year.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import type {
	Catechism,
	Collect,
	CreedItem,
	HeidelbergDay,
	OfficeId,
	PrayerItem
} from './texts.js';

/** A fixed Sunday that week counts start from, so a rotation never jumps at New Year. */
export const WEEK_ZERO = '2026-01-04';

/** Whole weeks since `WEEK_ZERO` (the week's Sunday), never negative. */
export function weekNumber(iso: string): number {
	return Math.max(0, Math.floor(daysFrom(WEEK_ZERO, sundayOnOrBefore(iso)) / 7));
}

/** The Westminster Shorter Catechism question for the week (107 questions, about two years round). */
export function catechismFor(iso: string, items: readonly Catechism[]): Catechism | null {
	if (!items.length) return null;
	return items[weekNumber(iso) % items.length] ?? null;
}

/** The Heidelberg Catechism's Lord's Day for the week (52, made for weekly use). */
export function heidelbergFor(iso: string, days: readonly HeidelbergDay[]): HeidelbergDay | null {
	if (!days.length) return null;
	return days[weekNumber(iso) % days.length] ?? null;
}

/** A creed of the month for the crew to know by heart: the Apostles' in odd months, the Nicene in even. */
export function creedOfMonth(iso: string, creeds: readonly CreedItem[]): CreedItem | null {
	const month = Number(iso.slice(5, 7));
	const want = month % 2 === 1 ? 'apostles' : 'nicene';
	return creeds.find((c) => c.id === want) ?? creeds[0] ?? null;
}

/** The collect of the week, by the week's Sunday key (church-year.ts). */
export function collectOfWeek(iso: string, collects: Record<string, Collect>): Collect | null {
	const { key } = yearDay(iso);
	return collects[key] ?? null;
}

export interface CrewPrayer {
	from: 'henry' | 'collect';
	title: string;
	text: string;
}

/**
 * The crew prayer: alternating weeks, Matthew Henry's Method for Prayer (a piece a week, round
 * and round) and the collect of the week. A week with no collect on file uses Henry; with no
 * Henry, the collect.
 */
export function crewPrayerFor(
	iso: string,
	henry: readonly PrayerItem[],
	collect: Collect | null
): CrewPrayer | null {
	const week = weekNumber(iso);
	const fromHenry = (): CrewPrayer | null => {
		if (!henry.length) return null;
		const item = henry[Math.floor(week / 2) % henry.length];
		return { from: 'henry', title: item.title, text: item.text };
	};
	const fromCollect = (): CrewPrayer | null =>
		collect ? { from: 'collect', title: collect.title, text: collect.text } : null;
	return week % 2 === 0 ? (fromHenry() ?? fromCollect()) : (fromCollect() ?? fromHenry());
}

/**
 * The hours each office is offered, by the church's clock (start inclusive, end exclusive; Compline
 * runs past midnight). One table: `officeAt` picks from it and `hourWords` describes it, so the
 * hour a page prints can never disagree with the office the clock opened.
 */
export const OFFICE_WINDOWS: readonly { id: OfficeId; from: number; to: number }[] = [
	{ id: 'morning', from: 5, to: 12 },
	{ id: 'noonday', from: 12, to: 16 },
	{ id: 'evening', from: 16, to: 21 },
	{ id: 'compline', from: 21, to: 5 }
];

const inWindow = (hour: number, w: { from: number; to: number }) =>
	w.from < w.to ? hour >= w.from && hour < w.to : hour >= w.from || hour < w.to;

/**
 * Which office of the Daily Office the clock suggests, by the church's hour: Morning until noon,
 * Noonday through the early afternoon, Evening from late afternoon, Compline late.
 */
export function officeAt(hour: number): OfficeId {
	return OFFICE_WINDOWS.find((w) => inWindow(hour, w))?.id ?? 'compline';
}

const clock = (h: number) =>
	h === 0 ? 'midnight' : h === 12 ? 'noon' : h < 12 ? `${h} a.m.` : `${h - 12} p.m.`;
const WHEN: Record<OfficeId, string> = {
	morning: 'Morning',
	noonday: 'Midday',
	evening: 'Evening',
	compline: 'Night'
};

/** The hour an office is offered, in words from OFFICE_WINDOWS ("Evening, 4 to 9 p.m."). */
export function hourWords(id: OfficeId): string {
	const w = OFFICE_WINDOWS.find((x) => x.id === id);
	if (!w) return '';
	const a = clock(w.from);
	const b = clock(w.to);
	const same = w.from < 12 === w.to < 12 && w.from !== 12 && w.to !== 12 && w.from < w.to;
	return `${WHEN[id]}, ${same ? a.replace(/ [ap]\.m\.$/, '') : a} to ${b}`;
}

export const OFFICE_NAME: Record<OfficeId, string> = {
	morning: 'Morning Prayer',
	noonday: 'Noonday Prayer',
	evening: 'Evening Prayer',
	compline: 'Compline'
};

/** M'Cheyne's plan has no 29 February of its own: that day repeats 28 February's readings. */
export function planDayKey(iso: string): string {
	const md = iso.slice(5);
	return md === '02-29' ? '02-28' : md;
}

/** Fixed blessings for serving milestones (NIV, through API.Bible): the reference only. */
export const ANNIVERSARY_BLESSING: Record<'year-1' | 'sundays-100', string> = {
	'year-1': 'Numbers 6:24-26',
	'sundays-100': 'Galatians 6:9'
};

/** A Sunday key a week ahead, for "next Sunday's collect" lines. */
export const nextWeek = (iso: string) => addDays(iso, 7);

/** The church's hour of the day, 0 to 23. */
export function churchHour(now: Date): number {
	const h = Number(
		new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: CHURCH_TZ })
			.format(now)
			.replace(/\D/g, '')
	);
	return h === 24 ? 0 : h;
}
