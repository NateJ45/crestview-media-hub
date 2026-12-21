// The yearly special services (docs/ROTA-MASTER-PLAN.md steps A0 and A6): which rows the
// Schedule needs so every yearly special is on it. A port of the Sheet's `sp_plan_`,
// `sp_easter_` and `sp_parseTimes_` (housekeeping.gs), for the housekeeping job to use.
// Pure: it plans and never writes. It never removes a row and never changes a row that
// already has a time.

const TBC = 'time to be confirmed';

/** Yearly specials held in the second (Contemporary) service's room: only its jobs are open. */
const SECOND_SERVICE: string[] = ['Ash Wednesday', 'Maundy Thursday'];

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const noon = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day, 12);

/** Easter Sunday for a year, as yyyy-mm-dd (Anonymous Gregorian algorithm). */
export function easter(year: number): string {
	const a = year % 19;
	const b = Math.floor(year / 100);
	const c = year % 100;
	const f = Math.floor((b + 8) / 25);
	const g = Math.floor((b - f + 1) / 3);
	const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const month = Math.floor((h + l - 7 * m + 114) / 31);
	const day = ((h + l - 7 * m + 114) % 31) + 1;
	return iso(noon(year, month, day));
}

const fromEaster = (days: number) => (year: number) =>
	iso(Date.parse(`${easter(year)}T12:00:00Z`) + days * 864e5);
const fixed = (month: number, day: number) => (year: number) => iso(noon(year, month, day));

/** The named days the Sheet's "When" dropdown offers. */
export const SPECIAL_DAYS: Record<string, (year: number) => string> = {
	'Ash Wednesday': fromEaster(-46),
	'Maundy Thursday': fromEaster(-3),
	'Good Friday': fromEaster(-2),
	'Ascension Day': fromEaster(39),
	// The fourth Thursday of November.
	'Thanksgiving Day': (year) => {
		const first = new Date(noon(year, 11, 1)).getUTCDay();
		return iso(noon(year, 11, 1 + ((4 - first + 7) % 7) + 21));
	},
	'Christmas Eve': fixed(12, 24),
	'Christmas Day': fixed(12, 25)
};

/** The first clock time in some text, as "7:00 pm"; '' when there is none. */
export function timeIn(text: string): string {
	const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/i.exec(text);
	if (!m) return '';
	return `${Number(m[1])}:${m[2] ?? '00'} ${m[3].toLowerCase().startsWith('p') ? 'pm' : 'am'}`;
}

/** "17:00" from a special service's own words ("one service at 5:00 pm"), or null. */
export function startOf(note: string): string | null {
	const m = /^(\d+):(\d+) (am|pm)$/.exec(timeIn(note));
	if (!m) return null;
	return `${String((Number(m[1]) % 12) + (m[3] === 'pm' ? 12 : 0)).padStart(2, '0')}:${m[2]}`;
}

/** "3pm, 5:00 pm" as separate times; what does not read as a time comes back in `bad`. */
export function parseTimes(text: string): { times: string[]; bad: string[] } {
	const times: string[] = [];
	const bad: string[] = [];
	for (const part of text.split(',').map((s) => s.trim())) {
		if (!part) continue;
		const t = timeIn(part);
		if (!t) bad.push(part);
		else if (!times.includes(t)) times.push(t);
	}
	return { times, bad };
}

/** One line of the yearly table: the name shown, the named day, the times typed. */
export interface YearlySpecial {
	name: string;
	when: string;
	times: string;
}

export interface SpecialPlan {
	/** Rows to add. `service` 0 or 1: whose jobs are open. */
	add: { date: string; note: string; service: 0 | 1 }[];
	/** "Time to be confirmed" rows to give a time: the index into the rows passed in. */
	fill: { index: number; note: string }[];
	problems: string[];
}

/** What to do so the Schedule has every yearly special from `today` to `end`, inclusive. */
export function planSpecials(
	table: YearlySpecial[],
	rows: { date: string; note: string }[],
	today: string,
	end: string
): SpecialPlan {
	const out: SpecialPlan = { add: [], fill: [], problems: [] };
	const titleOf = (note: string) => note.split(',')[0].trim().toLowerCase();
	for (const line of table) {
		const name = line.name.trim();
		const when = line.when.trim();
		if (!name && !when) continue;
		const day = Object.hasOwn(SPECIAL_DAYS, when) ? SPECIAL_DAYS[when] : null;
		if (!day) {
			out.problems.push(`"${name || '(no name)'}": pick a day from the When list.`);
			continue;
		}
		const title = name || when;
		const service = SECOND_SERVICE.includes(when) ? 1 : 0;
		const { times, bad } = parseTimes(line.times);
		for (const b of bad)
			out.problems.push(`${title}: "${b}" is not a time (write it like 7:00 pm).`);
		for (let year = Number(today.slice(0, 4)); year <= Number(end.slice(0, 4)); year++) {
			const date = day(year);
			if (date < today || date > end) continue;
			const there = rows.flatMap((r, index) =>
				r.date === date && titleOf(r.note) === title.toLowerCase() ? [{ index, ...r }] : []
			);
			if (!times.length) {
				if (there.length) continue;
				// A Sunday row needs a time, or it cannot be placed after the morning services.
				if (new Date(`${date}T12:00:00Z`).getUTCDay() === 0)
					out.problems.push(`${title} ${date} is on a Sunday: add its time first.`);
				else out.add.push({ date, note: `${title}, ${TBC}`, service });
				continue;
			}
			const open = there.filter((r) => !timeIn(r.note));
			for (const t of times) {
				if (there.some((r) => timeIn(r.note) === t)) continue;
				const waiting = open.shift();
				if (waiting) out.fill.push({ index: waiting.index, note: `${title}, ${t}` });
				else out.add.push({ date, note: `${title}, ${t}`, service });
			}
		}
	}
	return out;
}
