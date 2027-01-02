// Which team a slot, a training job or a Roster person belongs to (docs/CREATIVE-SPLIT-PLAN.md
// step 2, docs/REFERENCE.md "Creative leaders' desk"). Still on today's data: Photo and Video are
// Schedule L:M and Training G:H, and the Creative rota is Roster S. Every write on a Leaders desk
// asks these first, so a desk writes only its own team's cells.
import { jobNamed, jobRecord } from '#lib/catalog.js';
import { NO_TEAM, slotTeam as seatTeam } from '#lib/slots.js';
import { byDesk, isDesk, seatTeamOf, type SeatTeam } from '#lib/team-pick.js';
import { isCreativeSlot, type Person, type SlotKey, type Training } from '#lib/rota-types.js';
import type { TrainingJob } from '#lib/admin-info.js';
import type { LeaderTeam } from '#lib/capabilities.js';

/** The Creative team's training jobs (the Sheet's Training G:H when it has them). */
export const CREATIVE_TRAINING_JOBS = ['photo', 'video'] as const satisfies readonly TrainingJob[];

/** The team that owns this seat: its job's team in the catalogue (a hub-added team's own key). */
export function slotTeam(slot: string): SeatTeam {
	return seatTeam(slot);
}

/** The team whose leaders sign off this training job. */
export function jobTeam(job: string): SeatTeam {
	// A job the catalogue does not hold is nobody's, never AV's (`slotTeam` in slots.ts says why).
	const team = jobRecord(job)?.team;
	return team === undefined ? NO_TEAM : seatTeamOf(team);
}

/** The team a job's words belong to ("Photos", "Video" are Creative), for rows that carry only words. */
export function jobWordTeam(words: string): SeatTeam {
	const key = jobNamed(words) ?? words.trim().toLowerCase();
	if (/^(photo|photos|video)$/.test(key)) return 'creative';
	const team = jobTeam(key);
	// Free words ("Standby") read as AV's. An added job's key is no word: it stays nobody's.
	return team === NO_TEAM && !/^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(key) ? 'av' : team;
}

/**
 * On this team's rota: AV is Roster C "On rota"; Creative is Roster S "Creative rota" (contract
 * 1.10). A person may be on both. Never use one for the other: a Creative-only person is never
 * offered an AV job, and an AV person is never offered Photo or Video unless they are on Roster S.
 */
export function onTeamRota(p: Pick<Person, 'status' | 'creativeRota'>, team: SeatTeam): boolean {
	// A team added in the hub keeps its people in Roles, not on the Roster: never on either rota.
	return isDesk(team) && byDesk(team, { av: p.status === 'On rota', creative: !!p.creativeRota });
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

/** A Photo or Video mark of Training or Trained: the Training tab says they do Creative work. */
const MARKED = new Set(['training', 'trained']);

/** One membership row from Roles (team_members, team 'creative'), as much as the list needs. */
export interface CreativeRoleRow {
	subject: string;
	kind: 'rota' | 'email';
	/** The name typed for someone off the Roster. */
	name: string | null;
}

export interface CreativeTeam {
	/** Roster rota names on the Creative team, in Roster order: these can be put on a Sunday. */
	rota: string[];
	/** Why each is on it, for People and Roles ("Creative rota", "Roles", "Photo mark"). */
	why: Record<string, string[]>;
	/** Roles members with no Roster row: on the team, but a Sunday needs a Roster row first. */
	offRoster: { name: string }[];
}

/**
 * Who is on the Creative team: ONE list (flow audit package 6, Creative 3) that the Creative rota
 * picker and cover list, the Creative People page, Creative rota health and Roles all read. It is
 * Roster S "Creative rota", plus Roles' Creative team members, plus people On rota with a Photo or
 * Video mark of Training or Trained. People who have left (`until` before today) drop off. Roles
 * shows the same people, and also (as a hint) anyone who held a Photo or Video job lately. Pure.
 */
export function creativeTeam(
	people: readonly Person[],
	training: readonly Pick<Training, 'name' | 'photo' | 'video'>[],
	roles: readonly CreativeRoleRow[],
	today: string
): CreativeTeam {
	const lower = (s: string) => s.trim().toLowerCase();
	const live = people.filter((p) => !(p.until && p.until < today));
	const why = new Map<string, string[]>();
	const add = (rota: string, reason: string) => {
		const list = why.get(rota) ?? [];
		if (!list.includes(reason)) list.push(reason);
		why.set(rota, list);
	};
	const offRoster: { name: string }[] = [];
	for (const p of live) if (p.creativeRota) add(p.rota, 'Creative schedule');
	for (const r of roles) {
		const p =
			r.kind === 'rota'
				? live.find((x) => lower(x.rota) === lower(r.subject))
				: live.find((x) => x.email && lower(x.email) === lower(r.subject));
		if (p) add(p.rota, 'Roles');
		else if (r.kind === 'email') offRoster.push({ name: (r.name ?? '').trim() || 'Someone' });
	}
	// Marks count for people On rota, as Roles reads them (teams.ts derivedFrom): a "Not on rota"
	// person's old mark does not put them back on a Sunday.
	for (const p of live.filter((x) => x.status === 'On rota')) {
		const t = training.find((x) => x.name === p.full) ?? training.find((x) => x.name === p.rota);
		if (MARKED.has(lower(t?.photo ?? ''))) add(p.rota, 'Photo mark');
		if (MARKED.has(lower(t?.video ?? ''))) add(p.rota, 'Video mark');
	}
	const rota = live.filter((p) => why.has(p.rota)).map((p) => p.rota);
	return { rota, why: Object.fromEntries(why), offRoster };
}
