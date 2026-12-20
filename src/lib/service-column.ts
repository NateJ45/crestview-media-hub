// The service page's left column at a computer (docs/DESIGN.md "Service page"): what each section
// says beside its heading, whether that is work still waiting on this person, and whether it starts
// folded to that one line. Finished or empty starts folded; what needs doing, and what holds
// something to read, starts open. A person's own fold (`service:<id>` in nav_groups) wins over it.
import { plural } from './format.js';
import { clockIn, neededWords, type ServicePageData } from './service-page.js';
import { filesByService } from './worship.js';

export const COLUMN_IDS = [
	'teams',
	'times',
	'band',
	'there',
	'shoots',
	'files',
	'prep',
	'notes'
] as const;
export type ColumnId = (typeof COLUMN_IDS)[number];

export interface ColumnLine {
	/** "3 needed", "All filled", "None yet". */
	words: string;
	/** This person can do something about it, and it still needs doing. */
	need: boolean;
	/** How it starts, for someone who has never folded or opened it. */
	fold: boolean;
}

type Data = Pick<
	ServicePageData,
	'date' | 'today' | 'people' | 'times' | 'files' | 'shoots' | 'lead'
>;

/** The sections this person has, each with its line. One that is missing is not drawn. */
export function columnLines(d: Data): Partial<Record<ColumnId, ColumnLine>> {
	const ahead = d.date >= d.today;
	const out: Partial<Record<ColumnId, ColumnLine>> = {};
	const none: ColumnLine = { words: 'None yet', need: false, fold: true };

	if (d.people?.services.length) {
		const open = d.people.services.reduce((n, s) => n + s.total - s.filled, 0);
		out.teams = open
			? { words: ahead ? neededWords(open) : '', need: ahead && !!d.lead, fold: false }
			: { words: 'All filled', need: false, fold: true };
	}

	if (d.times) {
		const { services, rehearsals, band, callTimes } = d.times;
		if (services.length)
			out.times = {
				words: services.map((s) => s.time ?? clockIn(s.title) ?? s.title).join(', '),
				need: false,
				fold: true
			};
		if (band || rehearsals.length) {
			const set = new Set(rehearsals.map((r) => r.service));
			const needed = band?.services.filter((s) => s.needed) ?? [];
			const unset = needed.filter((s) => !s.words && !set.has(s.title)).length;
			const all = needed.length > 0 && unset === needed.length;
			const some = unset ? `${all ? 'Rehearsal' : `${unset} rehearsal`} not set` : '';
			out.band = {
				words: some || (band && !needed.length ? 'No band' : 'Rehearsal set'),
				need: ahead && !!band?.edit && unset > 0,
				// A player reads the rehearsal here, so only a day with none of it starts shut.
				fold: band?.edit ? !unset : needed.length ? all && !needed.some((s) => s.notes) : !!band
			};
		}
		if (callTimes.length) {
			const unset = callTimes.filter((r) => !r.words).length;
			const mine = callTimes.filter((r) => r.edit && !r.words).length;
			const leads = callTimes.some((r) => r.edit);
			out.there = {
				words: !unset ? 'All set' : unset === callTimes.length ? 'Not set yet' : `${unset} not set`,
				need: ahead && mine > 0,
				fold: leads ? !mine : unset === callTimes.length
			};
		}
	}

	if (d.shoots) {
		const { list, canAdd } = d.shoots;
		const open = list.reduce((n, s) => n + (s.open ? Math.max(0, s.needs - s.crew.length) : 0), 0);
		out.shoots = !list.length
			? none
			: {
					words: open ? neededWords(open) : plural(list.length, 'shoot'),
					need: ahead && canAdd && open > 0,
					fold: false
				};
	}

	if (d.files) {
		const f = d.files;
		const docs = f.docs ? filesByService(f.docs).reduce((n, s) => n + s.files.length, 0) : 0;
		const n = docs + f.playlists.length;
		const alerts = f.manage?.alerts.length ?? 0;
		const more = f.orderCame || f.readings.length > 0 || !!f.series;
		out.files = alerts
			? { words: `${alerts} to check`, need: true, fold: false }
			: n || more
				? { words: n ? plural(n, 'file') : '', need: false, fold: false }
				: none;
		if (f.prep) {
			const waiting = f.prep.filter((p) => p.status === 'waiting').length;
			out.prep = !f.prep.length
				? none
				: waiting
					? { words: `${waiting} waiting`, need: ahead && f.prepEdit, fold: false }
					: { words: 'All in', need: false, fold: true };
		}
		if (f.notes.length) {
			const n = f.notes.filter((x) => x.note).length;
			out.notes = n ? { words: plural(n, 'note'), need: false, fold: false } : none;
		}
	}
	return out;
}
