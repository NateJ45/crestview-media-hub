// Volunteer swaps (docs/REFERENCE.md "Swaps"): the rules for trading one person's job for another's, and
// the words for them. Pure, no bindings, tested in swaps.spec.ts. A swap changes nothing on the
// rota by itself: a coordinator approves it (src/lib/server/swaps.ts).
import {
	SLOT_KEYS,
	type Person,
	type Service,
	type SlotKey,
	type Training
} from '#lib/rota-types.js';
import { SLOT_INFO, type TrainingJob } from '#lib/admin-info.js';
import { onRotaFor, slotTeam } from '#lib/rota-teams.js';

export type SwapStatus =
	| 'open'
	| 'agreed'
	| 'approving'
	| 'done'
	| 'declined'
	| 'withdrawn'
	| 'refused'
	| 'expired'
	| 'stale'
	/** The Sheet took one half and would not put it back: a coordinator fixes it by hand. */
	| 'half';

/** Still waiting on someone. */
export const LIVE_STATUSES: readonly SwapStatus[] = ['open', 'agreed', 'approving'];

/** One person's job on one Schedule row. */
export interface Seat {
	person: string;
	serviceId: string;
	slot: SlotKey;
}

export interface RotaFacts {
	rows: readonly Service[];
	people: readonly Person[];
	training: readonly Training[];
	/** True when that row is over for that person (service-day.ts). */
	over?: (row: Service, person: string) => boolean;
}

const JOB_OF: Record<SlotKey, TrainingJob> = {
	tradStream: 'stream',
	tradSound: 'sound',
	tradPro: 'pro',
	tradCamera: 'camera',
	contSound: 'sound',
	contPro: 'pro',
	photo: 'photo',
	video: 'video'
};

export type Level = 'Trained' | 'Training';

/** Their Training tab level for the slot's job, null when they are neither. */
export function levelFor(facts: RotaFacts, name: string, slot: SlotKey): Level | null {
	const p = facts.people.find((x) => x.rota === name);
	if (!p) return null;
	const row =
		facts.training.find((t) => t.name === p.full) ?? facts.training.find((t) => t.name === p.rota);
	const level = row?.[JOB_OF[slot]];
	return level === 'Trained' || level === 'Training' ? level : null;
}

/** Two jobs one person cannot hold on the same day: the same service, or one covering both. */
export function clashes(a: SlotKey, b: SlotKey): boolean {
	const x = SLOT_INFO[a].service;
	const y = SLOT_INFO[b].service;
	return x === y || x === 'Both services' || y === 'Both services';
}

/** Would `person` be in two places on `row` if they took `take` after giving up `give`? */
function doubled(row: Service, person: string, take: SlotKey, give: SlotKey | null): boolean {
	return SLOT_KEYS.some(
		(k) => k !== take && k !== give && row.slots[k] === person && clashes(k, take)
	);
}

export type TradeProblem =
	| 'gone'
	| 'past'
	| 'moved'
	| 'same-person'
	| 'same-job'
	| 'not-on-rota'
	| 'other-team'
	| 'training'
	| 'away'
	| 'two-places';

export const TRADE_PROBLEM_WORDS: Record<TradeProblem, string> = {
	gone: 'That Sunday is no longer on the rota.',
	past: 'That Sunday has already happened.',
	moved: 'The rota has changed since this was asked.',
	'same-person': 'You cannot swap with yourself.',
	'same-job': 'That is the same job on the same Sunday.',
	'not-on-rota': 'Someone in this swap is not on the rota just now.',
	'other-team': 'Those jobs are on different teams, so they cannot be swapped.',
	training: 'One of the jobs needs training the other person does not have yet.',
	away: 'One of you is marked away that day.',
	'two-places': 'That would put someone in two places in one service.'
};

/**
 * May these two people trade seats? `give` is taken by `want.person` and `want` by
 * `give.person`. Returns null when they may, else why not.
 */
export function tradeProblem(facts: RotaFacts, give: Seat, want: Seat): TradeProblem | null {
	if (give.person === want.person) return 'same-person';
	if (give.serviceId === want.serviceId && give.slot === want.slot) return 'same-job';
	const a = facts.rows.find((r) => r.id === give.serviceId);
	const b = facts.rows.find((r) => r.id === want.serviceId);
	if (!a || !b) return 'gone';
	if (facts.over?.(a, give.person) || facts.over?.(b, want.person)) return 'past';
	if (a.slots[give.slot] !== give.person || b.slots[want.slot] !== want.person) return 'moved';
	// One team's jobs for the same team's (rota-teams.ts): Photo and Video swap only with each
	// other, between people on the Creative rota; the six AV jobs between people On rota.
	if (slotTeam(give.slot) !== slotTeam(want.slot)) return 'other-team';
	for (const name of [give.person, want.person]) {
		const p = facts.people.find((x) => x.rota === name);
		if (!p || !onRotaFor(p, give.slot)) return 'not-on-rota';
	}
	if (!levelFor(facts, want.person, give.slot) || !levelFor(facts, give.person, want.slot))
		return 'training';
	if (a.away.includes(want.person) || b.away.includes(give.person)) return 'away';
	const sameRow = a.id === b.id;
	if (
		doubled(a, want.person, give.slot, sameRow ? want.slot : null) ||
		doubled(b, give.person, want.slot, sameRow ? give.slot : null)
	)
		return 'two-places';
	return null;
}

export interface Partner {
	name: string;
	/** Their level on the job being offered. */
	level: Level;
	/** Their jobs that could be traded for it, soonest first (may be none). */
	seats: { serviceId: string; date: string; slot: SlotKey }[];
}

/**
 * Who could take this job: everyone on rota who is Trained or Training for it and could be there,
 * with the jobs of theirs that could come back in exchange. Trained first, then by name. Only
 * rota slots and training, both already visible to the team: never away dates or contacts
 * (someone away that day is simply not listed, as on the cover list).
 */
export function partners(facts: RotaFacts, give: Seat): Partner[] {
	const row = facts.rows.find((r) => r.id === give.serviceId);
	if (!row) return [];
	const out: Partner[] = [];
	for (const p of facts.people) {
		if (p.rota === give.person || !onRotaFor(p, give.slot)) continue;
		const level = levelFor(facts, p.rota, give.slot);
		if (!level || row.away.includes(p.rota)) continue;
		const seats: Partner['seats'] = [];
		for (const r of facts.rows)
			for (const slot of SLOT_KEYS) {
				if (r.slots[slot] !== p.rota) continue;
				if (!tradeProblem(facts, give, { person: p.rota, serviceId: r.id, slot }))
					seats.push({ serviceId: r.id, date: r.date, slot });
			}
		seats.sort((x, y) => x.date.localeCompare(y.date) || x.slot.localeCompare(y.slot));
		out.push({ name: p.rota, level, seats });
	}
	return out.sort(
		(x, y) =>
			Number(x.level === 'Training') - Number(y.level === 'Training') ||
			x.name.localeCompare(y.name)
	);
}

/** The seats `taker` could give back for `give` (an offer open to everyone). */
export function seatsToGive(facts: RotaFacts, give: Seat, taker: string): Partner['seats'] {
	return partners(facts, give).find((p) => p.name === taker)?.seats ?? [];
}
