// Which team a slot, a training job or a Roster person belongs to (docs/CREATIVE-SPLIT-PLAN.md
// step 2, docs/REFERENCE.md "Creative leaders' desk"). Still on today's data: Photo and Video are
// Schedule L:M and Training G:H, and the Creative rota is Roster S. Every write on a Leaders desk
// asks these first, so a desk writes only its own team's cells.
import { isCreativeSlot, type Person, type SlotKey } from '#lib/rota-types.js';
import type { TrainingJob } from '#lib/admin-info.js';
import type { LeaderTeam } from '#lib/capabilities.js';

/** The Creative team's training jobs (the Sheet's Training G:H when it has them). */
export const CREATIVE_TRAINING_JOBS = ['photo', 'video'] as const satisfies readonly TrainingJob[];

/** The team whose desk owns this Schedule slot: Photo and Video are Creative, the rest AV. */
export function slotTeam(slot: string): LeaderTeam {
	return isCreativeSlot(slot) ? 'creative' : 'av';
}

/** The team whose leaders sign off this training job. */
export function jobTeam(job: string): LeaderTeam {
	return job === 'photo' || job === 'video' ? 'creative' : 'av';
}

/** The team a job's words belong to ("Photos", "Video" are Creative), for rows that carry only words. */
export function jobWordTeam(words: string): LeaderTeam {
	return /^(photo|photos|video)$/i.test(words.trim()) ? 'creative' : 'av';
}

/**
 * On this team's rota: AV is Roster C "On rota"; Creative is Roster S "Creative rota" (contract
 * 1.10). A person may be on both. Never use one for the other: a Creative-only person is never
 * offered an AV job, and an AV person is never offered Photo or Video unless they are on Roster S.
 */
export function onTeamRota(p: Pick<Person, 'status' | 'creativeRota'>, team: LeaderTeam): boolean {
	return team === 'creative' ? !!p.creativeRota : p.status === 'On rota';
}

/** On the rota for this slot's team. */
export function onRotaFor(p: Pick<Person, 'status' | 'creativeRota'>, slot: SlotKey): boolean {
	return onTeamRota(p, slotTeam(slot));
}

/** The Creative rota's rota names, in Roster order. */
export function creativeRotaNames(people: Person[]): string[] {
	return people.filter((p) => !!p.creativeRota).map((p) => p.rota);
}

/** The worship band rota's rota names, in Roster order. */
export function bandRotaNames(people: Person[]): string[] {
	return people.filter((p) => !!p.bandRota).map((p) => p.rota);
}

/** On any rota: counted somewhere, never dropped as "off the rota". */
export function onAnyRota(p: Pick<Person, 'status' | 'creativeRota' | 'bandRota'>): boolean {
	return p.status === 'On rota' || !!p.creativeRota || !!p.bandRota;
}
