// What one date's service is called, for pages and the server alike (docs/FEATURE-RULES.md "Added
// services"): the ONE place that rule lives. A special service keeps its jobs on the Traditional or
// Contemporary seats, and its name and time in its note, so words read from the seat alone would say
// "Traditional" on Christmas Eve. Anything that names the service of a dated job asks here, with the
// row; `service-words.spec.ts` fails when new code names it from the seat. Pure, and small: pages
// import it.
import { serviceWords } from './admin-info.js';
import { serviceName } from './catalog.js';
import { jobWords as seatWords } from './part-words.js';
import type { SlotKey } from './rota-types.js';
import { timeIn } from './special-services.js';
import { jobWords as listWords } from './team.js';

/** What a name needs of a rota row (a `Service`, a `SundayCard`, an open job...). */
export interface RowWords {
	date: string;
	special: boolean;
	note: string;
}

/** "Late carol service" from "Late carol service, 10:30 pm". */
export function specialName(note: string): string {
	return note.split(',')[0].trim() || 'Special service';
}

/** A special service's name and start: "Christmas Eve, one service at 5:00 pm" is both. */
export const specialWords = (note: string): { name: string; time: string } => ({
	name: specialName(note),
	time: timeIn(note)
});

/**
 * A special row's own name with its start, "Christmas Eve 5:00 pm", or undefined on an ordinary
 * Sunday (the seat's own service then stands). The start is there because one day can hold two
 * services of one name (Setup's yearly table makes them), and no comma, as it sits in lists.
 */
export function placeOn(row: RowWords | undefined | null): string | undefined {
	if (!row?.special) return undefined;
	const { name, time } = specialWords(row.note);
	return time && !timeIn(name) ? `${name} ${time}` : name;
}

/** The service a job is in, in words: its name on that date, or the special's own name. */
export const serviceOn = (service: string, row: RowWords): string =>
	placeOn(row) ??
	(service === 'Both services' ? serviceWords(service) : serviceName(service, row.date));

/** "Sound, Traditional"; "Sound, Christmas Eve 5:00 pm" on a special. */
export const jobWordsOn = (slot: SlotKey, row: RowWords): string =>
	seatWords(slot, placeOn(row));

/** The jobs a person holds on a row: "Sound, Traditional and Camera, Contemporary". */
export const heldWordsOn = (
	jobs: readonly { role: string; service: string }[],
	row: RowWords
): string => listWords(jobs.map((j) => ({ ...j, service: placeOn(row) ?? j.service })));
