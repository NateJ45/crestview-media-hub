// "Is Sunday covered?" in one place (flow audit 2026-12-11, package 5). Needs you's top line,
// the Overview's Coverage lamp, the Schedule desk and This Sunday all answer it from this
// function, so they count the same jobs and say the same words. The jobs counted: every seat
// that is needed that day, plus Photo and Video when someone is on them (an empty
// Photo or Video is nobody doing it, never an open job: rota-types.ts). "Said yes" is a filled
// job whose person said "I'll be there".
import { fmtDay } from './admin-format.js';
import { jobName } from './catalog.js';
import { CREATIVE_SLOT_KEYS, isCreativeSlot, NOT_NEEDED, type SlotKey } from './rota-types.js';
import { serviceSlots, slotTeam, trainingJobOf } from './slots.js';

export interface CoverService {
	id: string;
	slots: Partial<Record<SlotKey, string>>;
}

/** A filled job's state, as `slotStates` gives it. Only `confirmed` counts as a yes. */
export type CoverStates = Record<string, Partial<Record<SlotKey, { status: string }>>>;

export interface SundayCover {
	date: string;
	/** "AV", "AV and Photo", "AV, Photo and Video". */
	teams: string;
	needed: number;
	filled: number;
	open: number;
	/** Filled jobs whose person said "I'll be there". */
	yes: number;
	/** "every job filled, 0 of 6 said yes" (no date). */
	words: string;
	/** "Sun, Dec 13: every job filled, 0 of 6 said yes", with ", AV and Photo" after the date when Photo or Video is counted. */
	line: string;
}

const CREATIVE_NAME: Record<string, string> = { photo: 'Photo', video: 'Video' };

const andList = (xs: string[]) =>
	xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

/**
 * How one service day stands, every row of that date together. `states` is keyed by service
 * id; a filled job missing from it counts as not yet. Null when the day has nothing to count.
 */
export function sundayCover(
	date: string,
	services: CoverService[],
	states: CoverStates = {}
): SundayCover | null {
	let needed = 0;
	let filled = 0;
	let yes = 0;
	const creative = new Set<string>();
	for (const s of services) {
		const st = states[s.id] ?? {};
		const count = (k: SlotKey) => {
			needed++;
			if (s.slots[k] === '') return;
			filled++;
			if (st[k]?.status === 'confirmed') yes++;
		};
		for (const k of serviceSlots(s.slots)) {
			const v = s.slots[k];
			if (v === undefined || v === NOT_NEEDED) continue;
			if (slotTeam(k) === 'creative') creative.add(trainingJobOf(k));
			count(k);
		}
		for (const k of CREATIVE_SLOT_KEYS) {
			const v = s.slots[k];
			if (!v || v === NOT_NEEDED) continue;
			creative.add(k);
			count(k);
		}
	}
	if (!needed) return null;
	const open = needed - filled;
	const teams = andList([
		'AV',
		...[
			...CREATIVE_SLOT_KEYS.filter((k) => creative.has(k)),
			...[...creative].filter((j) => !isCreativeSlot(j))
		].map((j) => CREATIVE_NAME[j] ?? jobName(j))
	]);
	const words = `${open ? `${open} ${open === 1 ? 'job' : 'jobs'} open` : 'every job filled'}, ${yes} of ${filled} said yes`;
	return {
		date,
		teams,
		needed,
		filled,
		open,
		yes,
		words,
		line: `${fmtDay(date)}${teams === 'AV' ? '' : `, ${teams}`}: ${words}`
	};
}

/** The covers of every date in a list of services, in date order (one per date). */
export function coversByDate<S extends CoverService & { date: string }>(
	services: S[],
	states: CoverStates = {}
): SundayCover[] {
	const dates = [...new Set(services.map((s) => s.date.slice(0, 10)))].sort();
	return dates
		.map((d) =>
			sundayCover(
				d,
				services.filter((s) => s.date.slice(0, 10) === d),
				states
			)
		)
		.filter((c): c is SundayCover => !!c);
}

/** The words without the date, for a screen that already shows it: "AV and Photo: every job filled, 0 of 6 said yes". */
export function coverWords(c: Pick<SundayCover, 'teams' | 'words'>): string {
	return c.teams === 'AV'
		? c.words.charAt(0).toUpperCase() + c.words.slice(1)
		: `${c.teams}: ${c.words}`;
}
