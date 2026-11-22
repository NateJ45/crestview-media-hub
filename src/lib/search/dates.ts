// Dates people type into the search: "Dec 24", "24 December", "12/24", "next Sunday",
// "this Sunday", "Christmas Eve", "Easter". Pure; `today` is yyyy-MM-dd in the church's
// time zone (the server sends it with the index).

const MONTHS = [
	'january',
	'february',
	'march',
	'april',
	'may',
	'june',
	'july',
	'august',
	'september',
	'october',
	'november',
	'december'
];

function monthOf(word: string): number | null {
	const w = word.toLowerCase().replace(/\.$/, '');
	if (w.length < 3) return null;
	const i = MONTHS.findIndex((m) => m.startsWith(w) || (w === 'sept' && m === 'september'));
	return i === -1 ? null : i + 1;
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function parts(day: string) {
	const [y, m, d] = day.split('-').map(Number);
	return { y, m, d };
}

/** Day of the week, 0 = Sunday, for a yyyy-MM-dd date. */
function weekday(day: string): number {
	const { y, m, d } = parts(day);
	return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(day: string, n: number): string {
	const { y, m, d } = parts(day);
	return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** The coming Sunday: today when today is a Sunday. */
export function comingSunday(today: string): string {
	return addDays(today, (7 - weekday(today)) % 7);
}

/** Western Easter Sunday (anonymous Gregorian algorithm). */
function easter(y: number): string {
	const a = y % 19;
	const b = Math.floor(y / 100);
	const c = y % 100;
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
	return iso(y, month, day);
}

/** A month and day with no year means the next one from today (today counts). */
function nextOf(today: string, m: number, d: number): string | null {
	const { y } = parts(today);
	for (const year of [y, y + 1]) {
		const day = iso(year, m, d);
		const real = new Date(Date.UTC(year, m - 1, d)).toISOString().slice(0, 10) === day;
		if (!real) return null;
		if (day >= today) return day;
	}
	return null;
}

export interface DateHit {
	date: string;
	/** "next Sunday" names a Sunday; "Dec 24" names a day that may not be one. */
	relative: boolean;
}

/** The day a query names, or null. Words around the date ("schedule dec 24") are fine. */
export function dateInQuery(query: string, today: string): DateHit | null {
	const q = query.toLowerCase().replace(/[,]/g, ' ').replace(/\s+/g, ' ').trim();
	if (!q) return null;

	if (/\b(this|coming) sunday\b|\bsunday coming\b|^sunday$/.test(q))
		return { date: comingSunday(today), relative: true };
	if (/\bnext sunday\b/.test(q)) {
		// On a weekday "next Sunday" is the coming one; on a Sunday it is a week on.
		const coming = comingSunday(today);
		return { date: coming === today ? addDays(today, 7) : coming, relative: true };
	}
	if (/\b(last|past) sunday\b/.test(q)) {
		const back = weekday(today) || 7;
		return { date: addDays(today, -back), relative: true };
	}
	if (/\bchristmas eve\b/.test(q)) {
		const d = nextOf(today, 12, 24);
		return d ? { date: d, relative: false } : null;
	}
	if (/\beaster\b/.test(q)) {
		const { y } = parts(today);
		const e = easter(y) >= today ? easter(y) : easter(y + 1);
		return { date: e, relative: true };
	}

	// 12/24 (American month first), optionally /2026 or /26.
	let m = q.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
	if (m) {
		const mo = Number(m[1]);
		const d = Number(m[2]);
		if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
		if (m[3]) {
			const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
			return { date: iso(y, mo, d), relative: false };
		}
		const day = nextOf(today, mo, d);
		return day ? { date: day, relative: false } : null;
	}

	// "dec 24", "december 24th", "24 dec", "24th of december".
	m = q.match(/\b([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?\b/);
	let month = m ? monthOf(m[1]) : null;
	let dayNum = m ? Number(m[2]) : 0;
	if (!month) {
		m = q.match(/\b(\d{1,2})(?:st|nd|rd|th)? (?:of )?([a-z]{3,9})\b/);
		month = m ? monthOf(m[2]) : null;
		dayNum = m ? Number(m[1]) : 0;
	}
	if (month && dayNum >= 1 && dayNum <= 31) {
		const day = nextOf(today, month, dayNum);
		return day ? { date: day, relative: false } : null;
	}
	return null;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = MONTHS.map((m) => m[0].toUpperCase() + m.slice(1, 3));

/** "Sun, Dec 24". */
export function shortDay(day: string): string {
	const { m, d } = parts(day);
	return `${DAY_NAMES[weekday(day)]}, ${MONTH_SHORT[m - 1]} ${d}`;
}

/** Words a Sunday can be found by: "december 24 dec 24 12/24". */
export function dateWords(day: string): string[] {
	const { m, d } = parts(day);
	return [`${MONTHS[m - 1]} ${d}`, `${MONTH_SHORT[m - 1].toLowerCase()} ${d}`, `${m}/${d}`];
}
