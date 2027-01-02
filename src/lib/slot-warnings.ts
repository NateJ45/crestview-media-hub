// The five things worth a second look when a leader puts a name on a job: away that day,
// already on that Sunday, over their monthly limit, asked not to do this job, not trained yet.
// One set of predicates: "Who could fill it" (`server/admin-fill.ts`) leaves a person out on
// exactly these, "Edit the schedule" says the same thing in words beside a pick, and a service
// page says it under the name (`lead.ts`). A warning never blocks a save: the list of who may hold
// a job does that. (The cover list also respects the services a person offers; that is a wish and
// has no word here.)
import { NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';
import { SLOT_INFO, type TrainingJob } from '#lib/admin-info.js';
import { jobName } from '#lib/catalog.js';
import { allSlots, parseSlot, trainingJobOf } from '#lib/slots.js';

/**
 * Which training mark covers each seat: the job's key. `training[job]` holds it for the old six
 * columns and, for a job added in the hub, from `job_marks`.
 */
export const SLOT_TRAINING: Record<SlotKey, TrainingJob> = new Proxy({} as Record<string, string>, {
	get: (_, k) => (typeof k === 'string' && parseSlot(k) ? trainingJobOf(k) : undefined)
}) as Record<SlotKey, TrainingJob>;

export type SlotWarning = 'away' | 'busy' | 'monthly' | 'never' | 'untrained';

/** What the check needs to know about one person: their Roster maximum and Training levels. */
export interface FillFacts {
	/** Roster "most a month", or 0 when they have not said. */
	max: number;
	/** Training level per job, as the Sheet has it. A job the Sheet has no column for is absent. */
	levels: Partial<Record<TrainingJob, string>>;
	/** The jobs they asked never to do, by job key. Absent when there are none. */
	never?: readonly string[];
}

/** The row shape the predicates read: a Schedule row or anything like it. */
export interface WarnRow {
	date: string;
	slots: Partial<Record<SlotKey, string>>;
	away: readonly string[];
}

/** A Roster "most a month" answer as a number; 0 means no limit given. */
export function monthMax(answer: string): number {
	const n = Number.parseInt(answer, 10);
	return Number.isFinite(n) && n > 0 ? n : 0;
}

/** The Sundays each person serves per month, keyed `rota:yyyy-MM`, over the rows given. */
export function monthDaysOf(services: readonly WarnRow[]): Map<string, Set<string>> {
	const out = new Map<string, Set<string>>();
	for (const s of services)
		for (const k of allSlots(s.slots)) {
			const v = s.slots[k];
			if (!v) continue;
			const key = `${v}:${s.date.slice(0, 7)}`;
			if (!out.has(key)) out.set(key, new Set());
			out.get(key)!.add(s.date);
		}
	return out;
}

/** Their "never" names this job, by its stored word or by its name today. */
export function askedNotTo(never: string, word: string): boolean {
	const said = never.toLowerCase();
	return [word, jobName(word)].some((w) => said.includes(w.toLowerCase()));
}

export const monthKey = (rota: string, date: string) => `${rota}:${date.slice(0, 7)}`;

/** Away that Sunday, by the Schedule's own away list. */
export const isAway = (row: WarnRow, rota: string) => row.away.includes(rota);

/** Holds a job on that row already (other than `except`, the job being looked at). */
export function isBusy(row: WarnRow, rota: string, except?: SlotKey): boolean {
	return allSlots(row.slots).some((k) => k !== except && row.slots[k] === rota);
}

/**
 * Serving that Sunday would take them past their monthly maximum. `days` is the Sundays they
 * serve that month; a Sunday already among them is not counted twice.
 */
export function overMonthly(max: number, days: ReadonlySet<string> | undefined, date: string) {
	if (max <= 0 || !days) return false;
	return days.size + (days.has(date) ? 0 : 1) > max;
}

/** Trained, or still Training (who serves with someone beside them): may be asked to cover. */
export const mayCover = (level: string | undefined) => level === 'Trained' || level === 'Training';

/**
 * The warnings for `person` on `slot` of `row`, in a fixed order. `facts` undefined (a name
 * the Roster does not know, "Not needed", nobody) gives none: nothing can be said.
 */
export function slotWarnings(input: {
	person: string;
	row: WarnRow;
	slot: SlotKey;
	facts: FillFacts | undefined;
	days: ReadonlySet<string> | undefined;
}): SlotWarning[] {
	const { person, row, slot, facts, days } = input;
	if (!person || person === NOT_NEEDED) return [];
	const out: SlotWarning[] = [];
	if (isAway(row, person)) out.push('away');
	if (isBusy(row, person, slot)) out.push('busy');
	if (!facts) return out;
	if (overMonthly(facts.max, days, row.date)) out.push('monthly');
	const job = SLOT_TRAINING[slot];
	if (facts.never?.includes(job)) out.push('never');
	// A job the Sheet keeps no Training column for (older Photo and Video) cannot be judged.
	if (job in facts.levels && !mayCover(facts.levels[job])) out.push('untrained');
	return out;
}

/** The reason in words, for a chip under the pick. */
export function warningWord(w: SlotWarning, row: WarnRow, person: string, slot: SlotKey): string {
	switch (w) {
		case 'away':
			return 'Away that day';
		case 'busy': {
			const same = allSlots(row.slots).some(
				(k) =>
					k !== slot && row.slots[k] === person && SLOT_INFO[k].service === SLOT_INFO[slot].service
			);
			return same ? 'Already on this service' : 'Already on that Sunday';
		}
		case 'monthly':
			return 'Over their monthly limit';
		case 'never':
			return 'Asked not to do this job';
		case 'untrained':
			return 'Not trained yet';
	}
}

/** The short word that rides in a dropdown label: "Pat, away". */
export const WARNING_SHORT: Record<SlotWarning, string> = {
	away: 'away',
	busy: 'already on',
	monthly: 'over their limit',
	never: 'asked not to',
	untrained: 'not trained yet'
};
