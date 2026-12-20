// Words only an email says about a day (docs/REFERENCE.md "Hub mail"): the day of the week, and a
// person's jobs as its card draws them. What a service is called is `service-words.ts`. Pure.
import { specialWords, type RowWords } from '#lib/service-words.js';
import type { MyJob } from './team-sundays.js';

/** "Thursday" */
export const weekdayOf = (iso: string): string =>
	new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
		weekday: 'long',
		timeZone: 'UTC'
	});

/** "See that Sunday", "See that Thursday": never a Sunday that is not one. */
export const seeDay = (iso: string): string => `See that ${weekdayOf(iso)}`;

/**
 * A person's jobs as an email draws them: on a special, its own name and the time in its note.
 * Arrival stays out, as on the hub's own pages. For drawing only: a calendar file takes the card.
 */
export function mailJobs(row: RowWords, jobs: readonly MyJob[]): MyJob[] {
	if (!row.special) return [...jobs];
	const { name, time } = specialWords(row.note);
	return jobs.map((j) => ({ ...j, service: name, time: time || null, also: null }));
}
