// One person's part on one Schedule row, as a short string and as words. Only ever built from
// the viewer's own cells, so it can never carry another name. Pure.
import { jobName } from '#lib/catalog.js';
import type { Service, SlotKey } from '#lib/rota-types.js';
import { bySlotOn, isSlotKey, slotsHeld } from '#lib/slots.js';
import { serviceWords } from '#lib/admin-info.js';
import { JOBS } from '#lib/team.js';

/** "Sound, Traditional"; on a special service `place` is its own name: "Sound, Christmas Eve". */
export const jobWords = (slot: SlotKey, place?: string) =>
	`${jobName(JOBS[slot].role)}, ${place || serviceWords(JOBS[slot].service)}`;
export const isSlot = (v: string): v is SlotKey => isSlotKey(v);

/** "tradSound+contPro", "standby", "learning", "away", or "" (not on that row). */
export function myPart(
	slots: SlotKey[],
	flags: { standby: boolean; learning: boolean; away: boolean }
): string {
	return [
		...slots,
		flags.standby ? 'standby' : '',
		flags.learning ? 'learning' : '',
		flags.away ? 'away' : ''
	]
		.filter(Boolean)
		.join('+');
}

export function partOf(row: Service | undefined, person: string): string {
	if (!row) return '';
	return myPart(slotsHeld(row.slots, person), {
		standby: row.standby === person,
		learning: row.learning === person,
		away: (row.away ?? []).includes(person)
	});
}

/**
 * Words for one part: "Sound, Contemporary and Stream, Traditional", "standing by". The string
 * keeps the stored order; the words are in the order of the date's service times.
 */
export function partWords(part: string, date: string, place?: string): string {
	const bits = part.split('+').filter(Boolean);
	const jobs = bits
		.filter(isSlot)
		.sort(bySlotOn(date))
		.map((k) => jobWords(k, place));
	if (bits.includes('away')) return 'away';
	if (jobs.length) return jobs.join(' and ');
	if (bits.includes('standby')) return 'standing by';
	if (bits.includes('learning')) return 'learning alongside';
	return '';
}
