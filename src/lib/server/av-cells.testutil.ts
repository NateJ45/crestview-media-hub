// Tests only: a day's jobs are `assignments` rows (0225 dropped av_sundays' job columns). These read
// and set them by the old column names, which history rows still use.
import type { DatabaseSync } from 'node:sqlite';
import { rotaSeats } from './av-seats-sql.js';
import { OLD_JOB_COLUMNS } from '#lib/backup-format.js';

type Cells = Record<string, string>;

/** av_sundays rows matching `tail`, each with its six old jobs under their column names. A job with
 *  no assignment row is left off, so a spec expecting '' fails when there is none. */
export function dayRows(raw: DatabaseSync, tail = '', ...params: string[]): Cells[] {
	const jobs = raw.prepare(
		`SELECT slot, person FROM assignments WHERE service_id = ? AND ${rotaSeats()}`
	);
	return raw
		.prepare(`SELECT * FROM av_sundays ${tail}`)
		.all(...params)
		.map((day) => {
			const by = new Map(jobs.all(day.service_id as string).map((a) => [a.slot, a.person]));
			const row = { ...day } as Cells;
			for (const [col, slot] of Object.entries(OLD_JOB_COLUMNS))
				if (by.has(slot)) row[col] = by.get(slot) as string;
			return row;
		});
}

/** Some columns of one day, job or not. Undefined when there is no such day. */
export function dayCells<K extends string>(
	raw: DatabaseSync,
	id: string,
	...cols: K[]
): Record<K, string> | undefined {
	const [day] = dayRows(raw, 'WHERE service_id = ?', id);
	return day && (Object.fromEntries(cols.map((c) => [c, day[c]])) as Record<K, string>);
}

/** One cell of one day. Throws when there is no such day. */
export const dayCell = (raw: DatabaseSync, id: string, col: string): string =>
	dayCells(raw, id, col)![col];

/** Put a person in a job behind the code's back. `bumpDay` also moves the day's version on, as a
 *  racing write does. */
export function setJob(
	raw: DatabaseSync,
	id: string,
	col: string,
	person: string,
	{ bumpDay = false } = {}
): void {
	const done = raw
		.prepare(
			`UPDATE assignments SET person = ?, version = version + 1 WHERE service_id = ? AND slot = ?`
		)
		.run(person, id, OLD_JOB_COLUMNS[col]);
	if (!done.changes) throw new Error(`No ${col} row for ${id}`);
	if (bumpDay)
		raw.prepare(`UPDATE av_sundays SET version = version + 1 WHERE service_id = ?`).run(id);
}
