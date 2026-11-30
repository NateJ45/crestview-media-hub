// "Your year" on My Sundays: one person's own numbers for the calendar year, never anyone
// else's. Pure, so the rules are tested without a page (my-year.spec.ts).
//
// A service day is a date with a regular (non-special) row, or a special service you are on
// (Christmas Eve counts for you, and is not counted for people who are not on it). You are "on" a day when your rota
// name is in any of its six job cells; two jobs that day still count once, and standing by or
// learning do not count. Days before today you were on are "served", today and later "ahead".
import { NOT_NEEDED, SLOT_KEYS, type Service } from '#lib/rota-types.js';
import { JOBS, type JobTone } from '#lib/team.js';

export type YearState = 'served' | 'ahead' | 'away' | 'off';

export interface YearDay {
	date: string;
	state: YearState;
	/**
	 * The job you are on that day (the first of your jobs, in the Sheet's column order), only for
	 * served and ahead days. Two jobs the same day still make one day.
	 */
	job?: JobTone;
}

export interface OverMonth {
	/** yyyy-MM */
	month: string;
	/** "March" */
	name: string;
	count: number;
}

export interface MyYear {
	year: number;
	days: YearDay[];
	served: number;
	ahead: number;
	/** The Roster's "max per month" as a number, or null when it is blank or not a number. */
	maxPerMonth: number | null;
	/** This month and later where the person is down for more than they asked for. */
	over: OverMonth[];
}

export const YEAR_STATE_WORDS: Record<YearState, string> = {
	served: 'Served',
	ahead: 'On the rota',
	away: 'Away',
	off: 'Not on'
};

type Row = Pick<Service, 'date' | 'special' | 'slots' | 'away'>;

/** "2", "2 a month", "Up to 3" -> the first number; anything else -> null. */
export function parseMax(v: string | null | undefined): number | null {
	const m = /\d+/.exec(String(v ?? ''));
	const n = m ? Number(m[0]) : NaN;
	return Number.isFinite(n) && n > 0 ? n : null;
}

const MONTH = (ym: string) =>
	new Date(`${ym}-01T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

export function myYear(rows: Row[], rota: string, today: string, maxPerMonth?: string): MyYear {
	const year = Number(today.slice(0, 4));
	const prefix = `${year}-`;
	const byDate = new Map<string, Row[]>();
	const name = rota.trim();
	const isOn = (r: Row) =>
		!!name && name !== NOT_NEEDED && SLOT_KEYS.some((k) => (r.slots[k] ?? '') === name);
	for (const r of rows) {
		const date = r.date.slice(0, 10);
		// A special service is a day only for the people on it.
		if (!date.startsWith(prefix) || (r.special && !isOn(r))) continue;
		byDate.set(date, [...(byDate.get(date) ?? []), r]);
	}
	const days: YearDay[] = [...byDate.keys()].sort().map((date) => {
		const day = byDate.get(date)!;
		const on =
			!!name &&
			name !== NOT_NEEDED &&
			day.some((r) => SLOT_KEYS.some((k) => (r.slots[k] ?? '') === name));
		const away = !!name && day.some((r) => r.away.includes(name));
		const state: YearState = on ? (date < today ? 'served' : 'ahead') : away ? 'away' : 'off';
		const slot = on
			? SLOT_KEYS.find((k) => day.some((r) => (r.slots[k] ?? '') === name))
			: undefined;
		return slot ? { date, state, job: JOBS[slot].tone } : { date, state };
	});

	const max = parseMax(maxPerMonth);
	const thisMonth = today.slice(0, 7);
	const perMonth = new Map<string, number>();
	for (const d of days) {
		if (d.state !== 'served' && d.state !== 'ahead') continue;
		const m = d.date.slice(0, 7);
		if (m < thisMonth) continue;
		perMonth.set(m, (perMonth.get(m) ?? 0) + 1);
	}
	const over =
		max === null
			? []
			: [...perMonth.entries()]
					.filter(([, n]) => n > max)
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([month, count]) => ({ month, name: MONTH(month), count }));

	return {
		year,
		days,
		served: days.filter((d) => d.state === 'served').length,
		ahead: days.filter((d) => d.state === 'ahead').length,
		maxPerMonth: max,
		over
	};
}

/**
 * Today counted as served: My Sundays calls this once your services today are over (the same
 * `servicesOver` signal as "Thanks for serving today"), so the numbers agree with the lead.
 */
export function withTodayServed<Y extends MyYear>(y: Y, today: string): Y {
	if (!y.days.some((d) => d.date === today && d.state === 'ahead')) return y;
	const days = y.days.map((d) =>
		d.date === today && d.state === 'ahead' ? { ...d, state: 'served' as const } : d
	);
	return { ...y, days, served: y.served + 1, ahead: y.ahead - 1 };
}

function list(parts: string[]): string {
	if (parts.length <= 1) return parts.join('');
	return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/**
 * The gentle pace line, in the person's own numbers only: "You asked for up to 2 a month.
 * You're down for 3 in March." Null when the Roster has no number for them.
 */
export function paceLine(y: Pick<MyYear, 'maxPerMonth' | 'over' | 'ahead'>): {
	text: string;
	over: boolean;
} | null {
	if (y.maxPerMonth === null) return null;
	const asked = `You asked for up to ${y.maxPerMonth} a month.`;
	if (y.over.length) {
		return {
			text: `${asked} You're down for ${list(y.over.map((o) => `${o.count} in ${o.name}`))}.`,
			over: true
		};
	}
	return {
		text: y.ahead ? `${asked} Your Sundays ahead fit that.` : asked,
		over: false
	};
}
