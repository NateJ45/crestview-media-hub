// The band's draft helper, pure (no D1, no clock): for each upcoming service with open seats it
// suggests people who are free, who play the position and who have served least so far. A preview
// only: the leader accepts one seat at a time through the guarded seat write (`setBandSlot`), so
// there is no second way to fill a seat. Like src/lib/rota-draft.ts it is deterministic: the same
// facts always give the same suggestions. Warnings are the band desk's neutral words and never
// block; a person who is away or already on that service is simply not suggested.
// docs/REFERENCE.md "Worship band rota" (Draft helper).

import { covers, type AwayRow } from '#lib/away-dates.js';
import {
	factsFor,
	slotWarnings,
	type FactPerson,
	type SkillLevel,
	type SlotWarning
} from '#lib/band.js';

export interface DraftSeat {
	positionId: string;
	seat: number;
	/** Who holds it ('' is open). */
	person: string;
	/** Optional seats are left to the leader, never suggested. */
	optional?: boolean;
}

export interface DraftService {
	key: string;
	date: string;
	/** Only services that need the band are drafted. */
	needed: boolean;
	seats: DraftSeat[];
}

export interface DraftSuggestion {
	serviceKey: string;
	date: string;
	positionId: string;
	seat: number;
	person: string;
	level: SkillLevel;
	/** The desk's neutral words for this pick (past their month, still learning). */
	warnings: SlotWarning[];
}

export interface DraftGap {
	serviceKey: string;
	date: string;
	positionId: string;
	seat: number;
	/** Neutral: why nobody is suggested. */
	word: string;
}

export interface BandDraft {
	suggestions: DraftSuggestion[];
	/** Open seats with nobody to suggest. */
	gaps: DraftGap[];
}

const LEVEL_RANK: Record<SkillLevel, number> = { leads: 0, plays: 1, learning: 2 };

type Away = Pick<AwayRow, 'person' | 'kind' | 'from' | 'to' | 'week'>;

/**
 * Suggestions for every open seat of every needed service, in date then seat order.
 * Optional seats are left to the leader. Each pick counts for the next, so one
 * person is not suggested twice for a service and the Sundays spread out.
 */
export function draftBand(i: {
	services: readonly DraftService[];
	people: readonly FactPerson[];
	away: readonly Away[];
}): BandDraft {
	// Work on a copy: each suggestion is laid in so later seats see it.
	const services = i.services
		.filter((s) => s.needed)
		.map((s) => ({ ...s, seats: s.seats.map((x) => ({ ...x })) }))
		.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key < b.key ? -1 : 1));
	const awayOf = (rota: string) => i.away.filter((a) => a.person === rota);
	const load = new Map<string, number>();
	const hold = (rota: string, positionId: string) => {
		bump(load, rota);
		bump(load, `${rota}|${positionId}`);
	};
	for (const s of services) for (const x of s.seats) if (x.person) hold(x.person, x.positionId);

	const out: BandDraft = { suggestions: [], gaps: [] };
	for (const svc of services) {
		for (const seat of svc.seats) {
			if (seat.person) continue;
			if (seat.optional) continue;
			const candidates = i.people
				.filter((p) => p.skills[seat.positionId])
				.filter((p) => !svc.seats.some((x) => x.person === p.rota))
				.filter((p) => !awayOf(p.rota).some((a) => covers(a, svc.date)))
				.map((p) => {
					const warnings = slotWarnings(
						factsFor({
							person: p,
							service: svc,
							positionId: seat.positionId,
							seat: seat.seat,
							services,
							away: awayOf(p.rota)
						})
					);
					return {
						p,
						level: p.skills[seat.positionId] as SkillLevel,
						over: warnings.some((w) => w.kind === 'monthly') ? 1 : 0,
						warnings
					};
				})
				.sort(
					(a, b) =>
						a.over - b.over ||
						LEVEL_RANK[a.level] - LEVEL_RANK[b.level] ||
						(load.get(a.p.rota) ?? 0) - (load.get(b.p.rota) ?? 0) ||
						(load.get(`${a.p.rota}|${seat.positionId}`) ?? 0) -
							(load.get(`${b.p.rota}|${seat.positionId}`) ?? 0) ||
						a.p.rota.localeCompare(b.p.rota)
				);
			const best = candidates[0];
			if (!best) {
				out.gaps.push({
					serviceKey: svc.key,
					date: svc.date,
					positionId: seat.positionId,
					seat: seat.seat,
					word: 'Not yet: nobody free who plays this'
				});
				continue;
			}
			seat.person = best.p.rota;
			hold(best.p.rota, seat.positionId);
			out.suggestions.push({
				serviceKey: svc.key,
				date: svc.date,
				positionId: seat.positionId,
				seat: seat.seat,
				person: best.p.rota,
				level: best.level,
				// The "marked as playing" word never applies: only people marked are suggested.
				warnings: best.warnings.filter((w) => w.kind !== 'position' || best.level === 'learning')
			});
		}
	}
	return out;
}

function bump(m: Map<string, number>, k: string) {
	m.set(k, (m.get(k) ?? 0) + 1);
}
