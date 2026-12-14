// Shaping data for the charts on My Sundays and Today. Pure, so the rules are tested
// (chart-data.spec.ts). Nothing here reads a table: every function takes numbers the page
// already has, so no chart needs new stored data and none can show someone else's numbers.
import { liveJobNames } from '#lib/job-names.js';
import type { YearDay } from '#lib/my-year.js';
import type { JobTone } from '#lib/team.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

export const JOB_WORDS: Record<JobTone, string> = liveJobNames({
	sound: 'Sound',
	pp: 'ProPresenter',
	stream: 'Stream',
	cam: 'Camera',
	photo: 'Photo',
	video: 'Video'
});
const JOB_ORDER: JobTone[] = ['sound', 'pp', 'stream', 'cam', 'photo', 'video'];

export interface MonthBar {
	/** yyyy-MM */
	month: string;
	/** "Mar" */
	short: string;
	/** "March" */
	long: string;
	/** Served Sundays this month by job, in the usual job order (only jobs with a count). */
	served: { job: JobTone; count: number }[];
	/** Sundays still ahead this month. */
	ahead: number;
}

export interface YearChart {
	months: MonthBar[];
	/** The legend: each job you served at least once, with its total. */
	jobs: { job: JobTone; count: number }[];
	servedTotal: number;
	aheadTotal: number;
}

/**
 * "Your year" by month: the person's own Sundays, served ones split by the job they did and
 * the ones still ahead as one amount. A day counts once (its first job). All twelve months are
 * kept so the year reads as a year.
 */
export function yearByMonth(days: YearDay[], year: number): YearChart {
	const months: MonthBar[] = MONTHS.map((short, i) => ({
		month: `${year}-${String(i + 1).padStart(2, '0')}`,
		short,
		long: MONTHS_LONG[i],
		served: [],
		ahead: 0
	}));
	const totals = new Map<JobTone, number>();
	let servedTotal = 0;
	let aheadTotal = 0;
	for (const d of days) {
		const m = months.find((x) => x.month === d.date.slice(0, 7));
		if (!m) continue;
		if (d.state === 'ahead') {
			m.ahead++;
			aheadTotal++;
		} else if (d.state === 'served') {
			servedTotal++;
			// A served day with no job on it (older data) stays in the total, out of the split.
			if (!d.job) continue;
			const row = m.served.find((s) => s.job === d.job);
			if (row) row.count++;
			else m.served.push({ job: d.job, count: 1 });
			totals.set(d.job, (totals.get(d.job) ?? 0) + 1);
		}
	}
	for (const m of months) {
		m.served.sort((a, b) => JOB_ORDER.indexOf(a.job) - JOB_ORDER.indexOf(b.job));
	}
	const jobs = JOB_ORDER.filter((j) => totals.has(j)).map((job) => ({
		job,
		count: totals.get(job)!
	}));
	return { months, jobs, servedTotal, aheadTotal };
}

/** The sentence a screen reader (or anyone) gets for one month of the chart. */
export function monthWords(m: MonthBar): string {
	const parts = m.served.map((s) => `${s.count} ${JOB_WORDS[s.job]}`);
	if (m.ahead) parts.push(`${m.ahead} still ahead`);
	const n = m.served.reduce((t, s) => t + s.count, 0) + m.ahead;
	return n
		? `${m.long}: ${n} ${n === 1 ? 'Sunday' : 'Sundays'} (${parts.join(', ')})`
		: `${m.long}: none`;
}

export interface CoverageCell {
	date: string;
	needed: number;
	filled: number;
	open: number;
	/** 0 to 1 */
	fraction: number;
	state: 'full' | 'open' | 'empty';
}

/**
 * One cell per Sunday for the coverage strip on Today: jobs filled of jobs needed. A Sunday
 * with nothing needed (no regular jobs) is left out. `state` is carried in words as well as
 * colour ("Full", "2 open"): amber for open, never red.
 */
export function coverageCells(
	weeks: { date: string; needed: number; filled: number; open: number }[],
	limit = 8
): CoverageCell[] {
	return weeks
		.filter((w) => w.needed > 0)
		.slice(0, limit)
		.map((w) => ({
			date: w.date.slice(0, 10),
			needed: w.needed,
			filled: w.filled,
			open: w.open,
			fraction: Math.min(1, w.filled / w.needed),
			state: w.open === 0 ? 'full' : w.filled === 0 ? 'empty' : 'open'
		}));
}

export const coverageWords = (c: CoverageCell) =>
	`${c.filled} of ${c.needed} jobs filled${c.open ? `, ${c.open} open` : ', all filled'}`;
