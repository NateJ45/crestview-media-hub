// What the "Add a service" panel checks before it saves, and what its foot says saving will do
// (docs/REFERENCE.md "Making services"). A start time is never left out by accident: it is set, or
// "No time yet" is ticked.
import { clockWords } from './service-change.js';
import { dayDate } from './team.js';

export interface MakeForm {
	name: string;
	dates: readonly string[];
	/** As time fields hold them, "19:00"; '' is a line nobody has filled in. */
	times: readonly string[];
	/** "No time yet" is ticked. */
	untimed: boolean;
	/** The one date is the first of many. */
	repeats: boolean;
}
export type MakeField = 'name' | 'dates' | 'times';

/** What is still missing, in the order the panel asks for it. */
export function makeNeeds(
	f: Pick<MakeForm, 'name' | 'dates' | 'times' | 'untimed'>
): { field: MakeField; message: string }[] {
	const out: { field: MakeField; message: string }[] = [];
	if (f.name.trim().length < 2) out.push({ field: 'name', message: 'Give it a name.' });
	if (!f.dates.length) out.push({ field: 'dates', message: 'Pick a date.' });
	if (!f.untimed && !f.times.some(Boolean))
		out.push({ field: 'times', message: 'Set a start time, or tick No time yet.' });
	return out;
}

const TOLD = 'Every place starts open. Nobody is asked or told.';
/** "Wed, Feb 10 at 7:00 pm. Every place starts open. Nobody is asked or told." */
export function makeWords(f: MakeForm): string {
	if (!f.dates.length || (!f.untimed && !f.times.some(Boolean))) return TOLD;
	const at = f.untimed ? [] : f.times.filter(Boolean).map(clockWords);
	const when = f.dates.length === 1 ? dayDate(f.dates[0]) : `${f.dates.length} dates`;
	const time = at.length ? ` at ${new Intl.ListFormat('en-US').format(at)}` : ', no time yet';
	return `${when}${time}${f.repeats ? ', and it repeats' : ''}. ${TOLD}`;
}
