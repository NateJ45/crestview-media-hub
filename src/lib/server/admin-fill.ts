// "Who could fill it": for each open slot, the people on rota who are trained on that
// job, free that Sunday and happy with that service. A pure function over the mirror's
// rows, so the overview stays a thin load and the rules are tested on their own.
import { placeOn } from '#lib/service-words.js';
import { jobName } from '#lib/catalog.js';
import { allSlots } from '#lib/slots.js';
import {
	isCreativeSlot,
	type Person,
	type Service,
	type SlotKey,
	type Training
} from '#lib/rota-types.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import {
	SLOT_TRAINING,
	isAway,
	isBusy,
	mayCover,
	monthDaysOf,
	monthKey,
	monthMax,
	overMonthly
} from '#lib/slot-warnings.js';
import { onRotaFor, slotTeam } from '#lib/rota-teams.js';

// The rules for who is left out live in slot-warnings.ts, shared with the Schedule's warnings.
export { SLOT_TRAINING };

export interface Candidate {
	/** Rota name, as the Schedule uses it. */
	name: string;
	/** Already the standby that Sunday: the first person to ask. */
	standby: boolean;
	/** Only offers this service as a backup. */
	backup: boolean;
	/** Jobs they already have in the window, so the load is shared. */
	load: number;
	/** Still training on this job: ask them only with someone trained beside them. */
	beside: boolean;
	/** Sundays they would serve that month if put in (the ones already on, plus this one). */
	monthAfter: number;
	/** Their Roster maximum a month, or 0 when they have not said. */
	monthMax: number;
	/** The last Sunday they served before today, if the history shows one. */
	lastServed: string | null;
	/** Times they offered to cover an open job lately ("I can do this"). */
	offered: number;
}

/** What the rota's past says about a person: used for the reason beside each name. */
export interface CoverHistory {
	lastServed: ReadonlyMap<string, string>;
	offers: ReadonlyMap<string, number>;
}

/** The most recent past Sunday each person served, from past service rows. */
export function lastServedFrom(past: Service[]): Map<string, string> {
	const out = new Map<string, string>();
	for (const s of past)
		for (const k of allSlots(s.slots)) {
			const v = s.slots[k];
			if (v && (out.get(v) ?? '') < s.date) out.set(v, s.date);
		}
	return out;
}

export interface FillSlot {
	id: string;
	date: string;
	special: boolean;
	/** A special service's own name, for the words people see; its places sit on the usual seats. */
	place?: string;
	slot: SlotKey;
	candidates: Candidate[];
	/** A Photo or Video job nobody free is trained for: the Creative team free that day, any
	 *  training, for "Ask the team" (flow audit round 2). Empty otherwise. */
	teamFree?: string[];
}

/** How a person's "Services" answer fits a service: 'yes', 'backup' or 'no'. */
export function serviceFit(answer: string, service: string): 'yes' | 'backup' | 'no' {
	const a = answer.toLowerCase();
	if (a === '' || a.includes('both') || service === 'Both services') return 'yes';
	const s = service.toLowerCase();
	for (const part of a.split(',')) {
		if (!part.includes(s)) continue;
		return part.includes('backup') ? 'backup' : 'yes';
	}
	return 'no';
}

/**
 * The people who could take each open slot, best first, at most `max` per slot. Trained
 * people come first; then people still Training on that job ("with someone beside"), those
 * with more Sunday steps signed off on its learning path first (`sundaySteps`, keyed
 * `rota:job`). Nobody already serving their Roster maximum of Sundays that month is listed.
 */
export function fillCandidates(
	services: Service[],
	people: Person[],
	training: Training[],
	max = 4,
	sundaySteps: Map<string, number> = new Map(),
	/** `serviceId:slot` of Photo / Video cells to treat as open (a cover search for one that was just freed). */
	alsoOpen: ReadonlySet<string> = new Set(),
	history: CoverHistory = { lastServed: new Map(), offers: new Map() },
	/** The Creative team's rota names (`creativeTeam`, rota-teams.ts); without it, Roster S only. */
	creativePool?: ReadonlySet<string>
): FillSlot[] {
	// Each slot's own team (rota-teams.ts): AV jobs from Roster C "On rota", Photo and Video from
	// the Creative team (the one list), so a Creative-only person is never offered an AV job.
	const pools = {
		av: people.filter((p) => onRotaFor(p, 'tradSound')),
		creative: people.filter((p) =>
			creativePool ? creativePool.has(p.rota) : onRotaFor(p, 'photo')
		)
	};
	const trainingFor = (p: Person) =>
		training.find((t) => t.name === p.full) ?? training.find((t) => t.name === p.rota);
	const load = new Map<string, number>();
	// Sundays served per person per month ("rota:yyyy-MM"), for the Roster's "up to N a month".
	const monthDays = monthDaysOf(services);
	for (const s of services)
		for (const k of allSlots(s.slots)) {
			const v = s.slots[k];
			if (v) load.set(v, (load.get(v) ?? 0) + 1);
		}
	/** Already serving their monthly maximum of Sundays (counting the rows given). */
	const full = (p: Person, date: string) =>
		overMonthly(monthMax(p.maxPerMonth), monthDays.get(monthKey(p.rota, date)), date);

	const out: FillSlot[] = [];
	for (const s of services) {
		// An empty Photo or Video is nobody doing it, not a gap, unless a cover search names it
		// (`alsoOpen`); every other empty seat is one.
		for (const k of allSlots(s.slots, s.date)) {
			if (isCreativeSlot(k) && !alsoOpen.has(`${s.id}:${k}`)) continue;
			if (s.slots[k] !== '') continue;
			const info = SLOT_INFO[k];
			// Typed words may use the stored word or the job's name today.
			const words = [info.word.toLowerCase(), jobName(info.word).toLowerCase()];
			const creative = slotTeam(k) === 'creative';
			const candidates: Candidate[] = [];
			for (const p of creative ? pools.creative : pools.av) {
				if (isBusy(s, p.rota) || isAway(s, p.rota)) continue;
				if (full(p, s.date)) continue;
				const level = trainingFor(p)?.[SLOT_TRAINING[k]];
				if (!mayCover(level)) continue;
				if (words.some((w) => p.prefs.never.toLowerCase().includes(w))) continue;
				const fit = serviceFit(p.services, info.service);
				if (fit === 'no') continue;
				candidates.push({
					name: p.rota,
					standby: s.standby === p.rota,
					backup: fit === 'backup',
					load: load.get(p.rota) ?? 0,
					beside: level === 'Training',
					monthAfter: (monthDays.get(monthKey(p.rota, s.date))?.size ?? 0) + 1,
					monthMax: monthMax(p.maxPerMonth),
					lastServed: history.lastServed.get(p.rota) ?? null,
					offered: history.offers.get(p.rota) ?? 0
				});
			}
			const steps = (c: Candidate) => sundaySteps.get(`${c.name}:${SLOT_TRAINING[k]}`) ?? 0;
			candidates.sort(
				(a, b) =>
					Number(a.beside) - Number(b.beside) ||
					(a.beside ? steps(b) - steps(a) : 0) ||
					Number(b.standby) - Number(a.standby) ||
					Number(a.backup) - Number(b.backup) ||
					a.load - b.load
			);
			out.push({
				id: s.id,
				date: s.date,
				special: s.special,
				place: placeOn(s),
				slot: k,
				candidates: candidates.slice(0, max),
				...(creative && !candidates.length
					? {
							teamFree: pools.creative
								.filter(
									(p) =>
										!isBusy(s, p.rota) &&
										!isAway(s, p.rota) &&
										!words.some((w) => p.prefs.never.toLowerCase().includes(w))
								)
								.map((p) => p.rota)
						}
					: {})
			});
		}
	}
	return out;
}
