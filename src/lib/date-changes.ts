// A date against its service type (docs/REFERENCE.md "This date or every later one"): which of a
// date's numbers, time or place are its own, and which seats open or close to give a job a new
// number. A date's job numbers are its seats, so nothing flags them: a date is "changed" when its
// seats differ from what the type usually had then. Nobody on a seat is ever taken off. Pure.
import {
	isFirstService,
	needOn,
	offOn,
	serviceIdOf,
	type Catalog,
	type DateChange,
	type ServiceKey
} from './catalog.js';
import { NOT_NEEDED, type SlotKey } from './rota-types.js';
import { parseSlot, SEAT_MAX, slotKeyFor } from './slots.js';

/** One ordinary date on the rota and its seats: a name, '' (needed) or '—' (not needed). */
export interface DatedRow {
	date: string;
	slots: Partial<Record<SlotKey, string>> | Record<string, string | undefined>;
}

const seatsOf = (row: DatedRow) => Object.entries(row.slots) as [SlotKey, string | undefined][];

/** The seats of one service's job that count on a date (not marked "not needed"), in order. */
export function openSeatsOf(row: DatedRow, type: ServiceKey, job: string): SlotKey[] {
	return seatsOf(row)
		.filter(([slot, person]) => {
			const s = parseSlot(slot);
			return !!s && s.part === type && s.job === job && (person ?? NOT_NEEDED) !== NOT_NEEDED;
		})
		.map(([slot]) => slot)
		.sort((a, b) => parseSlot(a)!.seat - parseSlot(b)!.seat);
}

/** Whether a service is on a date: the first two are, another one when it has a seat; never one
 *  deleted from the date. */
export function typeOnDate(row: DatedRow, type: ServiceKey): boolean {
	if (offOn(type, row.date)) return false;
	if (isFirstService(serviceIdOf(type))) return true;
	return seatsOf(row).some(
		([slot, person]) => parseSlot(slot)?.part === type && (person ?? NOT_NEEDED) !== NOT_NEEDED
	);
}

export interface Reshape {
	open: SlotKey[];
	close: SlotKey[];
	/** Who stays on although the number asked for is lower. */
	stay: string[];
}

/** The seats to open or close so a job has `target` on a date. Only empty seats ever close. */
export function reshape(row: DatedRow, type: ServiceKey, job: string, target: number): Reshape {
	const have = openSeatsOf(row, type, job);
	const out: Reshape = { open: [], close: [], stay: [] };
	for (let seat = 1; have.length + out.open.length < target && seat <= SEAT_MAX; seat++) {
		const slot = slotKeyFor(type, job, seat);
		if (!have.includes(slot)) out.open.push(slot);
	}
	const spare = have.filter((slot) => !(row.slots as Record<string, string>)[slot]);
	out.close = spare.reverse().slice(0, Math.max(have.length - target, 0));
	if (have.length - out.close.length > target)
		out.stay = have.map((s) => (row.slots as Record<string, string>)[s]).filter(Boolean);
	return out;
}

export interface JobDiff {
	job: string;
	count: number;
	usual: number;
}

/** The jobs of a service whose numbers on a date are not what the type usually had then. */
export function changedJobs(cat: Catalog, type: ServiceKey, row: DatedRow): JobDiff[] {
	if (!typeOnDate(row, type)) return [];
	const jobs = new Set(cat.typeJobs.filter((x) => x.type === type).map((x) => x.job));
	for (const [slot, person] of seatsOf(row)) {
		const s = parseSlot(slot);
		if (s && s.part === type && (person ?? NOT_NEEDED) !== NOT_NEEDED) jobs.add(s.job);
	}
	const out: JobDiff[] = [];
	for (const job of jobs) {
		const record = cat.jobs.find((j) => j.key === job);
		if (!record || record.retired || record.dayWide) continue;
		const count = openSeatsOf(row, type, job).length;
		const usual = needOn(cat, type, job, row.date);
		if (count !== usual) out.push({ job, count, usual });
	}
	return out;
}

export interface TypeDiff {
	type: ServiceKey;
	/** The date's own time and place, where it has them. */
	own: DateChange[];
	jobs: JobDiff[];
}

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/**
 * Whether a coming ordinary date carries a "Changed" mark. Past dates and specials never do: a
 * special is its own thing, and what was usual long ago is not kept.
 */
export const isChanged = (
	cat: Catalog,
	row: DatedRow & { special?: boolean },
	from = today()
): boolean => !row.special && row.date >= from && changedOn(cat, row).length > 0;

/** What a date has of its own, one entry per service that differs from its type. */
export function changedOn(cat: Catalog, row: DatedRow): TypeDiff[] {
	const out: TypeDiff[] = [];
	for (const t of cat.types) {
		if (t.retired) continue;
		const own = (cat.dated ?? []).filter(
			(x) => x.date === row.date && x.type === t.key && (x.field === 'time' || x.field === 'place')
		);
		const jobs = changedJobs(cat, t.key, row);
		if (own.length || jobs.length) out.push({ type: t.key, own, jobs });
	}
	return out;
}
