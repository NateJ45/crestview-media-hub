// Words every email says about a day (docs/REFERENCE.md "Hub mail"): the day of the week, and a
// special service by its own name and time. A special row keeps its jobs on the Traditional or
// Contemporary seats and its time in its note, so an email that reads the seats alone would say
// "Traditional" and no time. Pure.
import { serviceWords } from '#lib/admin-info.js';
import { specialName } from '#lib/day-services.js';
import { jobName, serviceName } from '#lib/catalog.js';
import { jobWords } from '#lib/part-words.js';
import type { SlotKey } from '#lib/rota-types.js';
import { timeIn } from '#lib/special-services.js';
import { JOBS, jobWords as teamJobWords } from '#lib/team.js';
import type { MyJob } from './team-sundays.js';

/** "Thursday" */
export const weekdayOf = (iso: string): string =>
	new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
		weekday: 'long',
		timeZone: 'UTC'
	});

/** "See that Sunday", "See that Thursday": never a Sunday that is not one. */
export const seeDay = (iso: string): string => `See that ${weekdayOf(iso)}`;

export interface RowWords {
	date: string;
	special: boolean;
	note: string;
}

/** A special service's name and start: "Christmas Eve, one service at 5:00 pm" is both. */
export const specialWords = (note: string): { name: string; time: string } => ({
	name: specialName(note),
	time: timeIn(note)
});

/** The service a job is in, in words: its name on that date, or the special's own name. */
export function serviceOn(service: string, row: RowWords): string {
	if (row.special) return specialWords(row.note).name;
	return service === 'Both services' ? serviceWords(service) : serviceName(service, row.date);
}

/** "Sound, Traditional" for a notice on the phone or in the bell; "Sound, Christmas Eve" on a special. */
export const jobWordsOn = (slot: SlotKey, row: RowWords): string =>
	row.special ? `${jobName(JOBS[slot].role)}, ${serviceOn('', row)}` : jobWords(slot);

/** A special row's own name, or undefined on an ordinary Sunday (the seat's own service then stands). */
export const placeOn = (row: RowWords | undefined | null): string | undefined =>
	row?.special ? serviceOn('', row) : undefined;

/** The jobs a person holds on a row, in words: "Sound, Traditional" or "Sound, Christmas Eve". */
export const heldWordsOn = (jobs: { role: string; service: string }[], row: RowWords): string =>
	teamJobWords(
		row.special ? jobs.map((j) => ({ ...j, service: serviceOn(j.service, row) })) : jobs
	);

/**
 * A person's jobs as an email draws them: on a special, its own name and the time in its note.
 * Arrival stays out, as on the hub's own pages. For drawing only: a calendar file takes the card.
 */
export function mailJobs(row: RowWords, jobs: readonly MyJob[]): MyJob[] {
	if (!row.special) return [...jobs];
	const { name, time } = specialWords(row.note);
	return jobs.map((j) => ({ ...j, service: name, time: time || null, also: null }));
}
