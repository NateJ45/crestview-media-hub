// "Your month" and "Your year" as a short story (docs/CHAT-NEXT-PLAN.md section 5): a person's own
// served days turned into a few plain sentences. Pure, own numbers only (the days are the
// person's own, `myYear`), nothing about anyone else, no ranking, no streak, never red. A month
// with nothing in it says so kindly and offers the year; it never says "you missed".
import { JOB_WORDS, MONTHS_LONG } from '#lib/chart-data.js';
import type { YearDay } from '#lib/my-year.js';
import type { JobTone } from '#lib/team.js';

export type StoryRange = 'month' | 'year';

export interface Story {
	range: StoryRange;
	/** "December" or "2026". */
	label: string;
	served: number;
	ahead: number;
	jobs: { job: JobTone; word: string; count: number }[];
	/** The month with the most served days, for the year only, and only when it stands out. */
	busiest: { name: string; count: number } | null;
	/** The story, one sentence a line. */
	lines: string[];
}

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const days = (n: number) => (n === 1 ? 'Sunday' : 'Sundays');

/** The range from the address: anything but "year" is the month. */
export const storyRange = (v: string | null): StoryRange => (v === 'year' ? 'year' : 'month');

export function storyOf(all: YearDay[], range: StoryRange, today: string): Story {
	const ym = today.slice(0, 7);
	const inRange = all.filter((d) => (range === 'year' ? true : d.date.slice(0, 7) === ym));
	const served = inRange.filter((d) => d.state === 'served');
	const ahead = inRange.filter((d) => d.state === 'ahead').length;
	const tally = new Map<JobTone, number>();
	for (const d of served) if (d.job) tally.set(d.job, (tally.get(d.job) ?? 0) + 1);
	const jobs = [...tally]
		.map(([job, count]) => ({ job, word: JOB_WORDS[job], count }))
		.sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
	const byMonth = new Map<string, number>();
	for (const d of served)
		byMonth.set(d.date.slice(0, 7), (byMonth.get(d.date.slice(0, 7)) ?? 0) + 1);
	const top = [...byMonth].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
	const busiest =
		range === 'year' && top && top[1] >= 2 && byMonth.size > 1
			? { name: MONTHS_LONG[Number(top[0].slice(5, 7)) - 1], count: top[1] }
			: null;
	const label = range === 'year' ? today.slice(0, 4) : MONTHS_LONG[Number(today.slice(5, 7)) - 1];
	const when = range === 'year' ? 'this year' : 'this month';

	const lines: string[] = [];
	if (served.length) lines.push(`You served on ${served.length} ${days(served.length)} ${when}.`);
	if (jobs.length)
		lines.push(
			`You ran ${jobs
				.map((j) => `${j.word} ${times(j.count)}`)
				.join(', ')
				.replace(/, ([^,]*)$/, ' and $1')}.`
		);
	if (busiest) lines.push(`${busiest.name} was your fullest month, with ${busiest.count}.`);
	if (ahead)
		lines.push(`${ahead} more ${days(ahead)} ${ahead === 1 ? 'is' : 'are'} on the rota ahead.`);
	if (!served.length && !ahead)
		lines.push(
			range === 'year'
				? 'Nothing on the rota for you this year yet. Your first Sunday starts the story.'
				: 'Nothing on the rota for you this month. The year view has the bigger picture.'
		);
	else if (!served.length) lines.push(`Your first ${days(1)} ${when} is still ahead.`);
	return { range, label, served: served.length, ahead, jobs, busiest, lines };
}
