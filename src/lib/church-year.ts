// The church year worked out in code (docs/CHAT-NEXT-PLAN.md section 6): Advent, Christmas,
// Epiphany, Lent, Holy Week, Easter, Pentecost and the long season after it. Easter comes from
// the Gregorian computus; everything else is counted from it. Pure and date-only: every function
// takes and returns yyyy-MM-dd strings (the church's date), so it never depends on a time zone.

export type Season =
	'advent' | 'christmas' | 'epiphany' | 'lent' | 'holy-week' | 'easter' | 'after-pentecost';

export const SEASON_NAME: Record<Season, string> = {
	advent: 'Advent',
	christmas: 'Christmas',
	epiphany: 'Epiphany',
	lent: 'Lent',
	'holy-week': 'Holy Week',
	easter: 'Easter',
	'after-pentecost': 'The season after Pentecost'
};

const DAY = 86_400_000;
const parse = (iso: string) => {
	const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
	return Date.UTC(y, m - 1, d);
};
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (iso: string, n: number) => fmt(parse(iso) + n * DAY);
export const daysFrom = (a: string, b: string) => Math.round((parse(b) - parse(a)) / DAY);
/** 0 = Sunday. */
export const weekday = (iso: string) => new Date(parse(iso)).getUTCDay();
/** The Sunday on or before this date (the week's Sunday). */
export const sundayOnOrBefore = (iso: string) => addDays(iso, -weekday(iso));
/** The Sunday on or after this date. */
export const sundayOnOrAfter = (iso: string) => addDays(iso, (7 - weekday(iso)) % 7);

/** Easter Sunday of a year (Gregorian computus, the anonymous algorithm). */
export function easterOf(year: number): string {
	const a = year % 19;
	const b = Math.floor(year / 100);
	const c = year % 100;
	const d = Math.floor(b / 4);
	const e = b % 4;
	const f = Math.floor((b + 8) / 25);
	const g = Math.floor((b - f + 1) / 3);
	const h = (19 * a + b - d - g + 15) % 30;
	const i = Math.floor(c / 4);
	const k = c % 4;
	const l = (32 + 2 * e + 2 * i - h - k) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const month = Math.floor((h + l - 7 * m + 114) / 31);
	const day = ((h + l - 7 * m + 114) % 31) + 1;
	return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The first Sunday of Advent in a calendar year (the Sunday on or after 27 November). */
export const adventOf = (year: number) => sundayOnOrAfter(`${year}-11-27`);

export interface KeyDates {
	advent: string;
	christmas: string;
	epiphany: string;
	ashWednesday: string;
	palmSunday: string;
	easter: string;
	pentecost: string;
	trinity: string;
	/** Advent of the next church year. */
	nextAdvent: string;
}

/** The dates of the church year that is running on this date (it begins at Advent). */
export function keyDates(iso: string): KeyDates {
	const y = Number(iso.slice(0, 4));
	const start = iso >= adventOf(y) ? y : y - 1;
	const easter = easterOf(start + 1);
	return {
		advent: adventOf(start),
		christmas: `${start}-12-25`,
		epiphany: `${start + 1}-01-06`,
		ashWednesday: addDays(easter, -46),
		palmSunday: addDays(easter, -7),
		easter,
		pentecost: addDays(easter, 49),
		trinity: addDays(easter, 56),
		nextAdvent: adventOf(start + 1)
	};
}

const ORD = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'];

/**
 * The key of a Sunday, which names its collect: advent-1 to advent-4, christmas-day, christmas-1,
 * christmas-2, epiphany, epiphany-1 and on, lent-1 to lent-5, palm-sunday, easter-day, easter-2 to
 * easter-7, pentecost, trinity, proper-1 to proper-29 (the nearest-Sunday rule of the 1979 book:
 * Proper N is the Sunday closest to 11 May plus a week for each step).
 */
export function sundayKey(date: string): string {
	const s = sundayOnOrBefore(date);
	const k = keyDates(s);
	if (s >= k.advent && s < k.christmas) return `advent-${daysFrom(k.advent, s) / 7 + 1}`;
	if (s === k.christmas) return 'christmas-day';
	if (s > k.christmas && s < k.epiphany)
		return daysFrom(k.christmas, s) <= 7 ? 'christmas-1' : 'christmas-2';
	if (s === k.epiphany) return 'epiphany';
	if (s > k.epiphany && s < k.ashWednesday)
		return `epiphany-${Math.ceil(daysFrom(k.epiphany, s) / 7)}`;
	if (s > k.ashWednesday && s < k.palmSunday)
		return `lent-${(daysFrom(k.ashWednesday, s) - 4) / 7 + 1}`;
	if (s === k.palmSunday) return 'palm-sunday';
	if (s === k.easter) return 'easter-day';
	if (s > k.easter && s < k.pentecost) return `easter-${daysFrom(k.easter, s) / 7 + 1}`;
	if (s === k.pentecost) return 'pentecost';
	if (s === k.trinity) return 'trinity';
	if (s > k.trinity && s < k.nextAdvent) {
		const may11 = `${s.slice(0, 4)}-05-11`;
		return `proper-${Math.max(1, Math.min(29, Math.round(daysFrom(may11, s) / 7) + 1))}`;
	}
	return 'proper-29';
}

/** "Third Sunday of Lent", "Easter Day": the words for a Sunday key. */
export function sundayLabel(key: string): string {
	const m = /^(advent|epiphany|lent|easter)-(\d)$/.exec(key);
	if (m) {
		const n = ORD[Number(m[2])];
		if (m[1] === 'advent') return `${n} Sunday of Advent`;
		if (m[1] === 'lent') return `${n} Sunday in Lent`;
		if (m[1] === 'epiphany') return `${n} Sunday after the Epiphany`;
		return `${n} Sunday of Easter`;
	}
	const fixed: Record<string, string> = {
		'christmas-day': 'Christmas Day',
		'christmas-1': 'First Sunday after Christmas',
		'christmas-2': 'Second Sunday after Christmas',
		epiphany: 'The Epiphany',
		'palm-sunday': 'Palm Sunday',
		'easter-day': 'Easter Day',
		pentecost: 'The Day of Pentecost',
		trinity: 'Trinity Sunday'
	};
	if (fixed[key]) return fixed[key];
	if (key === 'proper-29') return 'Christ the King';
	return 'A Sunday after Pentecost';
}

export interface YearDay {
	season: Season;
	/** One plain phrase for the day: the feast, the Sunday, or the season. */
	label: string;
	/** A named day when it is one ("Ash Wednesday", "Pentecost"), else null. */
	feast: string | null;
	/** The week's Sunday key, which names the collect of the week. */
	key: string;
}

/** The season of a date, a one-line label and the week's collect key. */
export function yearDay(iso: string): YearDay {
	const k = keyDates(iso);
	let season: Season;
	if (iso >= k.advent && iso < k.christmas) season = 'advent';
	else if (iso >= k.christmas && iso < k.epiphany) season = 'christmas';
	else if (iso >= k.epiphany && iso < k.ashWednesday) season = 'epiphany';
	else if (iso >= k.ashWednesday && iso < k.palmSunday) season = 'lent';
	else if (iso >= k.palmSunday && iso < k.easter) season = 'holy-week';
	else if (iso >= k.easter && iso <= k.pentecost) season = 'easter';
	else season = 'after-pentecost';
	const feasts: [string, string][] = [
		[k.ashWednesday, 'Ash Wednesday'],
		[k.palmSunday, 'Palm Sunday'],
		[addDays(k.easter, -3), 'Maundy Thursday'],
		[addDays(k.easter, -2), 'Good Friday'],
		[addDays(k.easter, -1), 'Holy Saturday'],
		[k.easter, 'Easter Day'],
		[addDays(k.easter, 39), 'Ascension Day'],
		[k.pentecost, 'The Day of Pentecost'],
		[k.trinity, 'Trinity Sunday'],
		[k.epiphany, 'The Epiphany'],
		[k.christmas, 'Christmas Day']
	];
	const feast =
		feasts.find(([d]) => d === iso)?.[1] ?? (iso.slice(5) === '10-31' ? 'Reformation Day' : null);
	const key = sundayKey(iso);
	return {
		season,
		label: feast ?? (weekday(iso) === 0 ? sundayLabel(key) : SEASON_NAME[season]),
		feast,
		key
	};
}

/** Reformation Sunday: the last Sunday of October that falls on or before 31 October. */
export const isReformationSunday = (iso: string) =>
	weekday(iso) === 0 && iso.slice(5, 7) === '10' && Number(iso.slice(8)) > 24;

/** Seasonal look names (section 5): a tint through tokens, nothing else. */
export const SEASON_LOOK: Record<Season, 'advent' | 'christmas' | 'ordinary' | 'lent' | 'easter'> =
	{
		advent: 'advent',
		christmas: 'christmas',
		epiphany: 'ordinary',
		lent: 'lent',
		'holy-week': 'lent',
		easter: 'easter',
		'after-pentecost': 'ordinary'
	};
