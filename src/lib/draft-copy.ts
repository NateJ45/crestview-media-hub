// What "Copy into the Schedule" would do, in numbers, before the leader confirms (pure).
// The copy itself (av-rota.ts applyDraftHub, or the Sheet's applyDraftRota while the Sheet is the
// master) decides the last skip, so every figure here is "about": it fills only EMPTY Schedule jobs, never someone already there, and skips a name that is away on the
// day or already on that service. Nothing here writes anything.
import { SLOT_INFO } from './admin-info.js';
import { plural } from './format.js';
import { NOT_NEEDED, type Service } from './rota-types.js';
import { serviceSlots, servicesOn } from './slots.js';

/** The few Service fields the preview reads (the page sends no more than this). */
export type CopyRow = Pick<Service, 'id' | 'date' | 'slots' | 'away'>;

export interface CopyPreview {
	/** Empty Schedule jobs the draft would fill, about. */
	filled: number;
	/** Empty jobs that stay open (no name in the draft, away, or already on that service). */
	open: number;
	/** Why, in words: "2 away, 1 already on that service". Empty when nothing stays open. */
	reasons: string;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const named = (v: string | undefined) => !!v && v.trim() !== '' && v !== NOT_NEEDED;

/** The Schedule row a draft row lands on: same id, else the only row on that date. */
function scheduleFor(d: CopyRow, schedule: CopyRow[]): CopyRow | undefined {
	const byId = schedule.find((s) => s.id === d.id);
	if (byId) return byId;
	const onDate = schedule.filter((s) => s.date === d.date);
	return onDate.length === 1 ? onDate[0] : undefined;
}

/**
 * Counts the empty Schedule jobs a copy would fill, up to `until` (the date the leader typed,
 * else the draft's "Apply until"; blank copies the whole draft).
 */
export function copyPreview(draft: CopyRow[], schedule: CopyRow[], until: string): CopyPreview {
	let filled = 0;
	let nobody = 0;
	let away = 0;
	let already = 0;
	for (const d of draft) {
		if (until && d.date > until) continue;
		const s = scheduleFor(d, schedule);
		if (!s) continue;
		const awayHere = [...d.away, ...s.away];
		// Names already on each service in this Schedule row, growing as the copy would add them.
		const onService: Record<string, string[]> = {};
		for (const k of serviceSlots(s.slots)) {
			const v = s.slots[k];
			if (!named(v)) continue;
			const { service } = SLOT_INFO[k];
			// Someone on a whole-day seat is at both services.
			for (const at of service === 'Both services' ? servicesOn(s.slots, s.date) : [service])
				(onService[at] ??= []).push(v!);
		}
		// The draft holds only the six columns, so an extra seat counts as one it has no name for.
		for (const k of serviceSlots(s.slots)) {
			if (s.slots[k] !== '') continue;
			const name = d.slots[k] ?? '';
			if (!named(name)) {
				// A draft that says "not needed" leaves nothing to fill; a blank is a job still open.
				if (name !== NOT_NEEDED) nobody++;
				continue;
			}
			if (awayHere.some((a) => same(a, name))) {
				away++;
				continue;
			}
			const here = (onService[SLOT_INFO[k].service] ??= []);
			if (here.some((n) => same(n, name))) {
				already++;
				continue;
			}
			here.push(name);
			filled++;
		}
	}
	const parts = [
		away ? `${away} away` : '',
		already ? `${already} already on that service` : '',
		nobody ? `${nobody} with no name in the draft` : ''
	].filter(Boolean);
	return { filled, open: away + already + nobody, reasons: parts.join(', ') };
}

/** Empty (needed) jobs in the Schedule from `from` to `until` (blank: no end), for before and after. */
export function emptyJobs(schedule: CopyRow[], from: string, until: string): number {
	let n = 0;
	for (const s of schedule) {
		if (s.date < from || (until && s.date > until)) continue;
		n += serviceSlots(s.slots).filter((k) => s.slots[k] === '').length;
	}
	return n;
}

/** "14 jobs filled, 3 still open" from the empty counts before and after the copy. */
export function resultLine(before: number, after: number): string {
	return `${plural(Math.max(0, before - after), 'job')} filled, ${after} still open`;
}
