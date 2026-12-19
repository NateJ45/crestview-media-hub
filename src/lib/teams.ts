// Teams and levels (docs/TEAMS-PLAN.md). Pure: no D1, no clock. A person's teams come from
// the Training tab and the schedule (AV and Creative, derived) plus stored rows
// (`team_members`, src/lib/server/team-members.ts). Team roles are strings of the form
// `team:level` that ride beside the base and grant roles in `rolesOf`, so CAPABILITIES stays
// the one map. AV has no stored lead level: Setup C10 makes a person `av:lead` (derived in
// `withTeamRoles`, capabilities.ts, docs/CREATIVE-SPLIT-PLAN.md step 1), so `team_members` and every
// function here still refuse to store it.
import type { Service, Training } from '#lib/rota-types.js';
import type { GrantRole } from '#lib/capabilities.js';
import { onTeamNames, teamNameIn, type TeamNameRow } from '#lib/team-names.js';

export const TEAM_IDS = ['av', 'creative', 'youth', 'worship'] as const;
export type TeamId = string;

export const TEAM_LEVELS = ['member', 'lead'] as const;
export type TeamLevel = (typeof TEAM_LEVELS)[number];

export const TEAM_ROLES = [
	'av:member',
	'creative:member',
	'creative:lead',
	'youth:member',
	'youth:lead',
	'worship:member',
	'worship:lead'
] as const;
/** `team:level`. The built-in roles are `TEAM_ROLES`; a team made later has its own (slice 8). */
export type TeamRole = `${string}:${TeamLevel}`;

export const TEAM_LABELS: Record<string, string> = {
	av: 'AV',
	creative: 'Creative',
	youth: 'Youth social',
	worship: 'Worship'
};

// The words come from the `teams` table (team-names.ts); the object above is the code default.
/** The code defaults, for a table of words that must know what a team was before it was renamed. */
export const DEFAULT_TEAM_LABELS: Record<string, string> = { ...TEAM_LABELS };

// The teams now in the `teams` table (slice 7): readers ask these instead of the four above, so a
// team made later shows up and a retired one leaves the pickers but keeps its past rows. A team
// that is missing from the table keeps its code default, so an unreadable table changes nothing.
let liveRows: readonly TeamNameRow[] = [];
onTeamNames((rows) => {
	liveRows = rows;
	for (const k of Object.keys(TEAM_LABELS))
		if (!(TEAM_IDS as readonly string[]).includes(k)) delete TEAM_LABELS[k];
	for (const t of TEAM_IDS) TEAM_LABELS[t] = teamNameIn(rows, t) ?? DEFAULT_TEAM_LABELS[t];
	for (const r of rows) {
		const n = teamNameIn(rows, r.key);
		if (n && !(TEAM_IDS as readonly string[]).includes(r.key)) TEAM_LABELS[r.key] = n;
	}
});

/** Every team that exists, retired ones too, in table order: for reading past rows. */
export function knownTeamIds(): TeamId[] {
	const keys = liveRows.map((r) => r.key);
	return [...keys, ...TEAM_IDS.filter((t) => !keys.includes(t))];
}

/** The teams still in use: for pickers and for new things. A retired team is not here. */
export function activeTeamIds(): TeamId[] {
	const retired = new Set(liveRows.filter((r) => r.retired).map((r) => r.key));
	return knownTeamIds().filter((t) => !retired.has(t));
}

/** Retired by a leader: its past rows stay, nothing new can start. */
export const isRetiredTeam = (t: string): boolean =>
	liveRows.some((r) => r.key === t && r.retired === true);

/**
 * "Different people at each service", the team's own choice on the People page. On: each service of
 * a day is filled by itself. Off: the same people do the whole day, so the place picker offers the
 * day's other services too and Photo and Video are one place for the day. It changes what is
 * offered, never who may be put on. `band` is the service page's name for the Worship team.
 */
export function eachService(team: string): boolean {
	const key = team === 'band' ? 'worship' : team;
	return liveRows.find((r) => r.key === key)?.eachService ?? key !== 'creative';
}

/**
 * One person has this job for the whole day. A job marked that way in Rota setup stays that way;
 * Photo and Video are marked for good, so for them the team's own choice decides. A special
 * service is the only one on its row, so there they are always for the day.
 */
export function wholeDayJob(
	j: { key: string; team: string; dayWide: boolean },
	special = false
): boolean {
	const byTeam = j.key === 'photo' || j.key === 'video';
	return j.dayWide && !(byTeam && !special && eachService(j.team));
}

/**
 * The day's one Photo or Video place, with nobody on it, while Creative has different people at
 * each service: it is not shown as needed. Whoever is already on it stays and shows.
 */
export const dayPlaceUnused = (slot: string, person: string | undefined, special = false) =>
	(slot === 'photo' || slot === 'video') && !person && !special && eachService('creative');

export const LEVEL_LABELS: Record<TeamLevel, string> = { member: 'Member', lead: 'Leader' };

/** The levels a team has: AV has members only. */
export function levelsOf(team: TeamId): readonly TeamLevel[] {
	return team === 'av' ? ['member'] : TEAM_LEVELS;
}

/** Any team that exists (the four, and any in the `teams` table), retired ones included. */
export const isTeamId = (v: unknown): v is TeamId =>
	typeof v === 'string' && knownTeamIds().includes(v);
/** One of the four built-in teams: the only ones with a Leaders desk or a code-built menu. */
export const isBuiltInTeam = (v: unknown): v is (typeof TEAM_IDS)[number] =>
	(TEAM_IDS as readonly string[]).includes(v as string);
export const isTeamLevel = (v: unknown): v is TeamLevel => TEAM_LEVELS.includes(v as TeamLevel);
/**
 * A role of a team in use. A retired team's roles read as no role at all (its rows stay, so
 * bringing the team back gives them back), and a team that is in no table has none.
 */
export function isTeamRole(v: unknown): v is TeamRole {
	if (typeof v !== 'string') return false;
	const [team, level, ...more] = v.split(':');
	return (
		!more.length &&
		isTeamLevel(level) &&
		activeTeamIds().includes(team) &&
		isValidMembership(team, level)
	);
}

/** The teams made in the hub that these roles are on (a role of a team in use that is not one of the four). */
export function dataTeamsOf(roles: readonly string[]): TeamId[] {
	const out: TeamId[] = [];
	for (const r of roles) {
		const p = parseTeamRole(r);
		if (p && !isBuiltInTeam(p.team) && !out.includes(p.team)) out.push(p.team);
	}
	return out;
}

/** A team and level that may exist together (never `av` with `lead`). */
export function isValidMembership(team: unknown, level: unknown): boolean {
	return isTeamId(team) && isTeamLevel(level) && levelsOf(team).includes(level);
}

/** The role string for a team and level, or null when that pair does not exist. */
export function teamRole(team: TeamId, level: TeamLevel): TeamRole | null {
	return isValidMembership(team, level) ? (`${team}:${level}` as TeamRole) : null;
}

export function parseTeamRole(role: unknown): { team: TeamId; level: TeamLevel } | null {
	if (!isTeamRole(role)) return null;
	const [team, level] = role.split(':') as [TeamId, TeamLevel];
	return { team, level };
}

export function teamRoleLabel(role: TeamRole): string {
	const p = parseTeamRole(role)!;
	return p.level === 'lead' ? `${TEAM_LABELS[p.team]} leader` : `${TEAM_LABELS[p.team]} member`;
}

/** Each old grant and the team role it becomes (editor and viewer stay grants). */
export const GRANT_TEAM_ROLE: Partial<Record<GrantRole, TeamRole>> = {
	worship: 'worship:member',
	worshipLead: 'worship:lead',
	creativeLead: 'creative:lead',
	youthCreator: 'youth:member',
	youthApprover: 'youth:lead'
};

export function teamRoleOf(grant: GrantRole): TeamRole | null {
	return GRANT_TEAM_ROLE[grant] ?? null;
}

/** Team roles are `youth:*` ones that exist only while the hub's Youth account setting is on. */
export const isYouthTeamRole = (r: TeamRole): boolean => r.startsWith('youth:');

// ---------- derived membership ----------

/** How far back a held job still counts as being on the team. */
export const DERIVED_WEEKS = 26;

const AV_TRAINING = ['sound', 'pro', 'stream', 'camera'] as const;
const CREATIVE_TRAINING = ['photo', 'video'] as const;
const AV_SLOTS = [
	'tradStream',
	'tradSound',
	'tradPro',
	'tradCamera',
	'contSound',
	'contPro'
] as const;
const CREATIVE_SLOTS = ['photo', 'video'] as const;

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

function dayBefore(today: string, days: number): string {
	const d = new Date(`${today.slice(0, 10)}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() - days);
	return d.toISOString().slice(0, 10);
}

/** The first date (yyyy-MM-dd) that still counts: 26 weeks before `today`. */
export function derivedSince(today: string): string {
	return dayBefore(today, DERIVED_WEEKS * 7);
}

/** A stored `team_members` row, cut down to what the rules need. */
export interface StoredTeam {
	team: TeamId;
	level: TeamLevel;
}

export interface TeamsInput {
	/** The Roster name (rota). Empty for someone off the Roster: nothing is derived. */
	rota: string;
	/** Live stored rows for this person. Invalid pairs (av lead) are ignored. */
	stored: readonly StoredTeam[];
	/** Their Training tab row, if any. */
	training: Pick<Training, 'sound' | 'pro' | 'stream' | 'camera' | 'photo' | 'video'> | null;
	/** Schedule rows dated `derivedSince(today)` or later (older ones are ignored here). */
	services: readonly Pick<Service, 'date' | 'slots'>[];
	/** Today, yyyy-MM-dd, on the church clock. */
	today: string;
	/**
	 * On the AV rota: Roster status (column C) On rota. Makes them an AV member even before
	 * their first AV slot or Training mark (docs/TEAM-AUDIENCES-PLAN.md slice 5), so an AV
	 * volunteer keeps every AV capability when those move from base `volunteer` to `av:member`.
	 * Optional: callers that leave it out derive from the Training tab and the schedule only.
	 */
	avRota?: boolean;
	/** Roster column S "Creative rota" (contract 1.10): a derived Creative member. Missing = false. */
	creativeRota?: boolean;
	/** On the worship band rota (band_members, overlaid on the mirror): a derived Worship member. Missing = false. */
	bandRota?: boolean;
}

export interface Membership {
	team: TeamId;
	level: TeamLevel;
	/** True when the Sheet (Training tab or schedule) makes them a member; a stored row cannot undo it. */
	derived: boolean;
}

const trainedIn = (v: string | null | undefined) => {
	const s = norm(v);
	return s === 'training' || s === 'trained';
};

/**
 * Where a derived membership comes from: the Training tab, the schedule, Roster "Creative rota"
 * (`roster`) or the Roster's AV column On rota (`avRota`).
 */
export type DerivedSource = 'training' | 'schedule' | 'roster' | 'avRota';

/**
 * The teams the Sheet makes this person a member of, and for each, where that comes from
 * (Training tab Training or Trained in the team's jobs; one of the team's slots in the last
 * 26 weeks or any ahead). Someone off the Roster (empty `rota`) has none. Never writes.
 */
export function derivedFrom(i: TeamsInput): Map<TeamId, DerivedSource[]> {
	const who = norm(i.rota);
	// No usable date (a caller with no clock): nothing is derived from the schedule.
	const since = /^\d{4}-\d{2}-\d{2}/.test(i.today) ? derivedSince(i.today) : null;
	const from = new Map<TeamId, Set<DerivedSource>>();
	const add = (team: TeamId, source: DerivedSource) =>
		from.set(team, (from.get(team) ?? new Set<DerivedSource>()).add(source));
	if (who) {
		if (i.avRota) add('av', 'avRota');
		const t = i.training;
		if (t) {
			if (AV_TRAINING.some((k) => trainedIn(t[k]))) add('av', 'training');
			if (CREATIVE_TRAINING.some((k) => trainedIn(t[k]))) add('creative', 'training');
		}
		for (const s of i.services) {
			if (!since) break;
			if (s.date.slice(0, 10) < since) continue;
			if (AV_SLOTS.some((k) => norm(s.slots[k]) === who)) add('av', 'schedule');
			if (CREATIVE_SLOTS.some((k) => norm(s.slots[k]) === who)) add('creative', 'schedule');
		}
		if (i.creativeRota) add('creative', 'roster');
		if (i.bandRota) add('worship', 'roster');
	}
	return new Map([...from].map(([team, sources]) => [team, [...sources]]));
}

/**
 * Which teams this person is on, and at which level. AV and Creative membership is derived
 * (see `derivedFrom`); stored rows add to it. A lead is always also a member. One entry per
 * team, at the highest level held. Never writes.
 */
export function teamsFor(i: TeamsInput): Membership[] {
	const derived = new Set(derivedFrom(i).keys());
	const level = new Map<TeamId, TeamLevel>();
	for (const r of i.stored) {
		if (!isValidMembership(r.team, r.level)) continue;
		if (r.level === 'lead' || !level.has(r.team)) level.set(r.team, r.level);
	}
	for (const team of derived) if (!level.has(team)) level.set(team, 'member');
	// The four first teams in their usual order, then any team made in the hub (slice 8): a stored row
	// for a team added later must become a role at sign-in, or its people hold nothing (slice 9 walk).
	const order = [
		...TEAM_IDS,
		...[...level.keys()].filter((t) => !(TEAM_IDS as readonly string[]).includes(t))
	];
	return order
		.filter((t) => level.has(t))
		.map((team) => ({
			team,
			level: level.get(team)!,
			derived: derived.has(team)
		}));
}

/** The role strings for some memberships (a lead also holds the member role). */
export function teamRolesFor(
	memberships: readonly Pick<Membership, 'team' | 'level'>[],
	opts: { youthOn: boolean }
): TeamRole[] {
	const out = new Set<TeamRole>();
	for (const m of memberships) {
		const lead = teamRole(m.team, 'lead');
		const member = teamRole(m.team, 'member');
		if (m.level === 'lead' && lead) out.add(lead);
		if (member) out.add(member);
	}
	return [...out].filter((r) => opts.youthOn || !isYouthTeamRole(r));
}

/** Old grants as team roles (worship to worship:member and so on); the others have none. */
export function teamRolesFromGrants(grants: readonly GrantRole[]): StoredTeam[] {
	const out: StoredTeam[] = [];
	for (const g of grants) {
		const p = parseTeamRole(teamRoleOf(g));
		if (p) out.push(p);
	}
	return out;
}

// ---------- who may change a team's members (used by later steps) ----------

/**
 * The teams whose lead the person is, from their team roles. The ONE helper that reads lead
 * teams out of a role list. A team role (`creative:lead`) is data the hub stores and derives,
 * not a role name a permission is decided on: whether a lead may open the page is
 * `can(roles, 'teams.lead')`, and what they may change is `mayManageTeamMember` below.
 */
export function leadTeamsOf(roles: readonly string[]): TeamId[] {
	return activeTeamIds().filter((t) => roles.includes(`${t}:lead`));
}

/**
 * May the actor add, change or archive a `level` member of `team`? Admins: any team and level
 * (never `av` lead, which does not exist). A lead (creative, youth, worship): members only,
 * never leads, and only of their own team. Youth members are added by the youth lead or an
 * admin only, which is this same rule. Coordinators and everyone else: no (AV membership is
 * derived from the Sheet).
 */
export function mayManageTeamMember(
	/** `can(roles, 'roles.manage')`: the admin power is a capability result, never a role name. */
	canManageRoles: boolean,
	actorLeadTeams: readonly TeamId[],
	team: TeamId,
	level: TeamLevel
): boolean {
	if (!isValidMembership(team, level)) return false;
	if (canManageRoles) return true;
	return level === 'member' && team !== 'av' && actorLeadTeams.includes(team);
}
