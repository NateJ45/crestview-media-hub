// Rota health: how hard the rota leans on each person, worked out live from the mirrored
// Schedule, Away, Training and Roster (docs/REFERENCE.md "Rota health"). Pure functions, no D1, so the
// page, the staff card and the daily stats share one set of definitions:
// - a service day is a date with at least one non-special row; specials are left out;
// - a person serves a day when their name is in any job slot that day: any seat, Photo and Video
//   included (two jobs on one day count once; standby and learning do not count);
// - share = days served / service days in the year; pace bands at 1 in 3 and 1 in 2.
import { SHEET_TRAINING_JOBS, type SheetTrainingJob } from './admin-info.js';
import {
	NOT_NEEDED,
	type Person,
	type Service,
	type SlotKey,
	type Training
} from './rota-types.js';
import { allSlots, extraSlots, trainingJobOf } from './slots.js';
import { jobInUse } from './catalog.js';

export type Pace = 'sustainable' | 'strained' | 'over';
export const PACE_WORDS: Record<Pace, string> = {
	sustainable: '1 in 3 or less',
	strained: 'Up to 1 in 2',
	over: 'Over 1 in 2'
};
/** A light load is info (sky), never green: red and green are status only. Always shown with
 * PACE_WORDS beside it. */
export const PACE_TONE: Record<Pace, 'info' | 'warn' | 'bad'> = {
	sustainable: 'info',
	strained: 'warn',
	over: 'bad'
};

export function paceOf(share: number): Pace {
	if (share <= 1 / 3 + 1e-9) return 'sustainable';
	if (share <= 0.5 + 1e-9) return 'strained';
	return 'over';
}

/** Which slots make up each job on the bench, in the Training tab's words. */
// Photo and Video are whole-Sunday slots with no Trained / bench pool of their own yet, so they
// are not here: the bench skips them. They do count towards a person's load (servedByDay).
export const JOB_SLOTS: Record<SheetTrainingJob, SlotKey[]> = {
	sound: ['tradSound', 'contSound'],
	pro: ['tradPro', 'contPro'],
	stream: ['tradStream'],
	camera: ['tradCamera']
};
export const JOB_ORDER: SheetTrainingJob[] = ['sound', 'pro', 'stream', 'camera'];
/** The bench jobs still in use: a job a team has stopped using is never short of people. */
const jobsInUse = () => JOB_ORDER.filter((j) => jobInUse(j));

const holds = (v: string | undefined) => {
	const t = (v ?? '').trim();
	return t !== '' && t !== NOT_NEEDED ? t : null;
};
const yearOf = (iso: string) => Number(iso.slice(0, 4));

/** Every service day in the mirror (sorted), and who served each one. */
export function servedByDay(services: Service[]) {
	const byDay = new Map<string, Set<string>>();
	for (const s of services) {
		if (s.special) continue;
		const who = byDay.get(s.date) ?? new Set<string>();
		for (const k of allSlots(s.slots)) {
			const name = holds(s.slots[k]);
			if (name) who.add(name);
		}
		byDay.set(s.date, who);
	}
	const days = [...byDay.keys()].sort();
	return { days, byDay };
}

export function yearsIn(days: string[]): number[] {
	return [...new Set(days.map(yearOf))].sort((a, b) => a - b);
}

/** The year the page opens on: this year, or next year from December once its rows exist. */
export function defaultYear(today: string, years: number[]): number {
	const y = yearOf(today);
	if (today.slice(5, 7) === '12' && years.includes(y + 1)) return y + 1;
	if (years.includes(y)) return y;
	return years.at(-1) ?? y;
}

export interface Run {
	length: number;
	start: string;
	end: string;
	/** Every day of the run, for the strip. */
	days: string[];
}

export interface PersonLoad {
	rota: string;
	/** Days served in the chosen year, and the share of its service days. */
	served: number;
	share: number;
	pace: Pace;
	/** The year before, or null when they served none of it. */
	prev: number | null;
	prevShare: number | null;
	/** On the Roster as On rota now (people who left show last year only). */
	current: boolean;
	/** Their busiest calendar month in the year, against the max per month they gave. */
	busiest: { month: string; count: number } | null;
	maxPerMonth: number | null;
	overMax: boolean;
	/** Longest run of service days in a row that touches the year (it may cross into the next). */
	run: Run | null;
	/** Their first service day from today that they are not on, if they have Sundays ahead. */
	nextOff: string | null;
}

function longestRun(days: string[], served: (d: string) => boolean, year: number): Run | null {
	let best: Run | null = null;
	let cur: string[] = [];
	const close = () => {
		if (!cur.length) return;
		const touches = cur.some((d) => yearOf(d) === year);
		if (touches && (!best || cur.length > best.length))
			best = { length: cur.length, start: cur[0], end: cur.at(-1)!, days: cur };
		cur = [];
	};
	for (const d of days) {
		if (served(d)) cur = [...cur, d];
		else close();
	}
	close();
	return best;
}

export interface TeamSummary {
	year: number;
	serviceDays: number;
	people: number;
	avgShare: number;
	above3: number;
	above2: number;
	everySunday: number;
	/** Share of all jobs held by the busiest three people. */
	busiestThree: number;
	/** Longest run of anyone in the year. */
	longestRun: number;
}

export interface LoadReport {
	year: number;
	years: number[];
	team: TeamSummary;
	prevTeam: TeamSummary | null;
	people: PersonLoad[];
}

function jobsHeld(services: Service[], year: number): Map<string, number> {
	const n = new Map<string, number>();
	for (const s of services) {
		if (s.special || yearOf(s.date) !== year) continue;
		for (const k of allSlots(s.slots)) {
			const name = holds(s.slots[k]);
			if (name) n.set(name, (n.get(name) ?? 0) + 1);
		}
	}
	return n;
}

function team(
	year: number,
	yearDays: string[],
	byDay: Map<string, Set<string>>,
	services: Service[],
	runs: number[]
): TeamSummary | null {
	if (!yearDays.length) return null;
	const counts = new Map<string, number>();
	for (const d of yearDays)
		for (const p of byDay.get(d) ?? []) counts.set(p, (counts.get(p) ?? 0) + 1);
	const shares = [...counts.values()].map((c) => c / yearDays.length);
	const jobs = [...jobsHeld(services, year).values()].sort((a, b) => b - a);
	const total = jobs.reduce((a, b) => a + b, 0);
	return {
		year,
		serviceDays: yearDays.length,
		people: counts.size,
		avgShare: shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : 0,
		above3: shares.filter((s) => s > 1 / 3 + 1e-9).length,
		above2: shares.filter((s) => s > 0.5 + 1e-9).length,
		everySunday: [...counts.values()].filter((c) => c === yearDays.length).length,
		busiestThree: total ? jobs.slice(0, 3).reduce((a, b) => a + b, 0) / total : 0,
		longestRun: Math.max(0, ...runs)
	};
}

/** Per-person load for one year against the year before. */
export function loadReport(
	services: Service[],
	people: Person[],
	today: string,
	year?: number
): LoadReport {
	const { days, byDay } = servedByDay(services);
	const years = yearsIn(days);
	const y = year && years.includes(year) ? year : defaultYear(today, years);
	const yearDays = days.filter((d) => yearOf(d) === y);
	const prevDays = days.filter((d) => yearOf(d) === y - 1);
	const roster = new Map(people.map((p) => [p.rota, p]));

	const names = new Set<string>();
	for (const d of [...yearDays, ...prevDays]) for (const p of byDay.get(d) ?? []) names.add(p);

	const ahead = days.filter((d) => d >= today);
	const rows: PersonLoad[] = [...names].map((rota) => {
		const on = (d: string) => byDay.get(d)?.has(rota) ?? false;
		const served = yearDays.filter(on).length;
		const prev = prevDays.filter(on).length;
		const months = new Map<string, number>();
		for (const d of yearDays)
			if (on(d)) months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + 1);
		const busiest = [...months.entries()].sort(
			(a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
		)[0];
		const p = roster.get(rota);
		const max = Number.parseInt(p?.maxPerMonth ?? '', 10);
		const maxPerMonth = Number.isFinite(max) && max > 0 ? max : null;
		const share = yearDays.length ? served / yearDays.length : 0;
		return {
			rota,
			served,
			share,
			pace: paceOf(share),
			prev: prev ? prev : null,
			prevShare: prev && prevDays.length ? prev / prevDays.length : null,
			current: !!p && onRotaFrom(p, `${y}-01-01`),
			busiest: busiest ? { month: busiest[0], count: busiest[1] } : null,
			maxPerMonth,
			overMax: !!(maxPerMonth && busiest && busiest[1] > maxPerMonth),
			run: served ? longestRun(days, on, y) : null,
			nextOff: ahead.some(on) ? (ahead.find((d) => !on(d)) ?? null) : null
		};
	});
	rows.sort(
		(a, b) => b.served - a.served || (b.prev ?? 0) - (a.prev ?? 0) || a.rota.localeCompare(b.rota)
	);

	const runsIn = (yr: number) =>
		[...names].map((rota) => {
			const on = (d: string) => byDay.get(d)?.has(rota) ?? false;
			const days_ = days.filter((d) => yearOf(d) === yr);
			let best = 0;
			let cur = 0;
			for (const d of days_) {
				cur = on(d) ? cur + 1 : 0;
				best = Math.max(best, cur);
			}
			return best;
		});

	return {
		year: y,
		years,
		team: team(y, yearDays, byDay, services, runsIn(y)) ?? {
			year: y,
			serviceDays: 0,
			people: 0,
			avgShare: 0,
			above3: 0,
			above2: 0,
			everySunday: 0,
			busiestThree: 0,
			longestRun: 0
		},
		prevTeam: team(y - 1, prevDays, byDay, services, runsIn(y - 1)),
		people: rows
	};
}

/** The usual number of a job's slots needed on a service day (median over the days given). */
export function perSunday(services: Service[], job: SheetTrainingJob, days: string[]): number {
	const want = new Set(days);
	const byDay = new Map<string, number>();
	for (const s of services) {
		if (s.special || !want.has(s.date)) continue;
		const seats = [
			...(JOB_SLOTS[job] ?? []),
			...extraSlots(s.slots).filter((k) => trainingJobOf(k) === job)
		];
		const n = seats.filter((k) => (s.slots[k] ?? '').trim() !== NOT_NEEDED).length;
		byDay.set(s.date, (byDay.get(s.date) ?? 0) + n);
	}
	const xs = [...byDay.values()].sort((a, b) => a - b);
	if (!xs.length) return 0;
	return xs[Math.floor(xs.length / 2)];
}

const norm = (s: string) => s.trim().toLowerCase();

/** Training rows of people who are On rota now (the Training tab uses full names). */
/**
 * On the rota from a day on: status On rota, and their Roster "until" (last Sunday) not
 * before that day. Someone leaving on Dec 27 still counts this year, not next.
 */
export function onRotaFrom(p: Person, from: string): boolean {
	return p.status === 'On rota' && !(p.until && p.until < from);
}

export function currentTraining(training: Training[], people: Person[], from = ''): Training[] {
	const current = people.filter((p) => onRotaFrom(p, from));
	const keys = new Set(current.flatMap((p) => [norm(p.full), norm(p.rota)]).filter(Boolean));
	return training.filter((t) => keys.has(norm(t.name)));
}

export interface BenchJob {
	job: SheetTrainingJob;
	perSunday: number;
	trained: number;
	learning: number;
	/** Trained people needed for each to serve about 1 Sunday in 3. */
	needed: number;
	/** Chance a service day is short of this job at the real away rate. */
	short: number;
	/** The same at the target (needed) trained count. */
	shortAtTarget: number;
}

/**
 * Chance fewer than `need` of `n` trained people are free, each away with chance `q`
 * independently (memo Appendix A). Real absences cluster at holidays, so it is a floor.
 */
export function shortChance(n: number, need: number, q: number): number {
	if (need <= 0) return 0;
	if (n < need) return 1;
	let p = 0;
	for (let away = n - need + 1; away <= n; away++)
		p += choose(n, away) * q ** away * (1 - q) ** (n - away);
	return Math.min(1, Math.max(0, p));
}

function choose(n: number, k: number): number {
	let r = 1;
	for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
	return r;
}

/**
 * The real away rate: names in the Away column per service day, over the on-rota team size,
 * across the service days given (the last 52 weeks).
 */
export function awayRate(services: Service[], days: string[], teamSize: number): number {
	if (!days.length || teamSize <= 0) return 0;
	const want = new Set(days);
	const byDay = new Map<string, Set<string>>();
	for (const s of services) {
		if (s.special || !want.has(s.date)) continue;
		const set = byDay.get(s.date) ?? new Set<string>();
		for (const a of s.away) if (a.trim()) set.add(a.trim());
		byDay.set(s.date, set);
	}
	const total = [...byDay.values()].reduce((n, s) => n + s.size, 0);
	return Math.min(1, total / days.length / teamSize);
}

export function bench(
	services: Service[],
	training: Training[],
	people: Person[],
	days: string[],
	q: number,
	from = ''
): BenchJob[] {
	const rows = currentTraining(training, people, from);
	return jobsInUse().map((job) => {
		const vals = rows.map((t) => norm(String(t[job] ?? '')));
		const each = perSunday(services, job, days);
		const trained = vals.filter((v) => v === 'trained').length;
		return {
			job,
			perSunday: each,
			trained,
			learning: vals.filter((v) => v.startsWith('training') || v.startsWith('learning')).length,
			needed: each * 3,
			short: shortChance(trained, each, q),
			shortAtTarget: shortChance(each * 3, each, q)
		};
	});
}

/** Memo Figure 6: share of Sundays per person for a team size and people needed a Sunday. */
export function whatIfShare(team: number, perDay: number, away = 0.05): number {
	if (team <= 0) return 1;
	return Math.min(1, perDay / (team * (1 - away)));
}

/** Average share of the next 52 weeks of service days, for the daily trend (no names). */
export function aheadShare(services: Service[], today: string, to: string): number | null {
	const { days, byDay } = servedByDay(services);
	const ahead = days.filter((d) => d >= today && d <= to);
	if (!ahead.length) return null;
	const counts = new Map<string, number>();
	for (const d of ahead)
		for (const p of byDay.get(d) ?? []) counts.set(p, (counts.get(p) ?? 0) + 1);
	const shares = [...counts.values()].map((c) => c / ahead.length);
	return shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : null;
}

// ---------- the rule of three ----------

/** At least this many people able to do a job alone, so one away week never strands it. */
export const SOLO_MIN = 3;

export interface SoloJob {
	job: SheetTrainingJob;
	/** People on the rota whose Training tab says Trained. */
	solo: number;
	under: boolean;
}

export function soloTrained(training: Training[], people: Person[], from: string): SoloJob[] {
	const current = currentTraining(training, people, from);
	return jobsInUse().map((job) => {
		const solo = current.filter((t) => t[job] === 'Trained').length;
		return { job, solo, under: solo < SOLO_MIN };
	});
}

// ---------- more than they asked ----------

/** More than this many Sundays in one month is worth a look, whatever the person said. */
export const MONTH_MAX = 2;

export interface HeavyMonth {
	name: string;
	/** yyyy-MM */
	month: string;
	count: number;
	/** The Roster's "up to N a month"; null when blank or "every Sunday is OK". */
	asked: number | null;
	/** Over their own number, not only over two. */
	beyondAsked: boolean;
}

/**
 * Anyone down for more than two Sundays in a month, or more than they asked, from the month of
 * `today` on. Special services are left out, as everywhere on this page. A month that has
 * already finished is not listed.
 */
export function heavyMonths(services: Service[], people: Person[], today: string): HeavyMonth[] {
	const thisMonth = today.slice(0, 7);
	const { days, byDay } = servedByDay(services);
	const counts = new Map<string, number>();
	for (const d of days) {
		if (d.slice(0, 7) < thisMonth) continue;
		for (const name of byDay.get(d) ?? []) {
			const key = `${d.slice(0, 7)}|${name}`;
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
	}
	return [...counts]
		.flatMap(([key, count]) => {
			const [month, name] = key.split('|');
			const max = Number.parseInt(people.find((p) => p.rota === name)?.maxPerMonth ?? '', 10);
			const asked = max > 0 && max < 5 ? max : null;
			const beyondAsked = asked !== null && count > asked;
			return count > MONTH_MAX || beyondAsked ? [{ name, month, count, asked, beyondAsked }] : [];
		})
		.sort(
			(a, b) => a.month.localeCompare(b.month) || b.count - a.count || a.name.localeCompare(b.name)
		);
}

export { SHEET_TRAINING_JOBS };
