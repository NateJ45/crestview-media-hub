// The events rota, pure parts shared by the server module, the pages and the tests: types,
// form checking, who may manage which team's events, the Upcoming / Mine / Past split and the
// words. No bindings, no clock. Server side (D1): src/lib/server/events.ts. docs/REFERENCE.md "Events rota".
//
// An event belongs to ONE team (AV, Creative, Youth social, Worship) and needs a crew: a list of
// roles, each a name, how many, and optionally a Training tab job. People get on it by taking an
// open place themselves or by a lead or coordinator putting them in. Nothing here is the Sheet.
import { catalog, hubTime, jobRecord, needOn, type Catalog } from '#lib/catalog.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import {
	activeTeamIds,
	knownTeamIds,
	leadTeamsOf,
	parseTeamRole,
	TEAM_LABELS,
	type TeamId
} from '#lib/teams.js';
import { validDate } from '#lib/shoots.js';
import { reachesAll } from '#lib/team-reach.js';
// Lower-case am and pm, as the rail, My Sundays and Meetings write times.
import { clockWords } from '#lib/meetings.js';

export type EventStatus = 'open' | 'archived';
/** A job in the catalogue (`jobs.key`): the job lists Rota setup edits, the Sunday rota's and more. */
export type EventJobKey = string;

/** The six first jobs: the only ones the old `event_roles.job_key` column can hold. */
export const FIRST_JOBS: readonly string[] = ['sound', 'pro', 'camera', 'stream', 'photo', 'video'];

export const MAX_ROLES = 12;
export const MAX_NEEDS = 12;

export interface EventPlace {
	/** The assignment's id (a manager's "Take off" names it). */
	id: string;
	person: string;
	source: 'taken' | 'assigned';
	at: string;
}

export interface EventRole {
	id: string;
	name: string;
	needs: number;
	jobKey: EventJobKey | null;
	position: number;
	/** Live places only (giving one back archives the row). */
	places: EventPlace[];
}

export interface HubEvent {
	id: string;
	team: TeamId;
	title: string;
	date: string;
	start: string;
	endTime: string | null;
	/** The room's words: a saved place's name now, or what was typed once. */
	place: string;
	/** The saved place, or '' for none or somewhere typed once. */
	placeId: string;
	notes: string;
	status: EventStatus;
	/** Not shown to the team yet: only people who may manage the team see it. */
	draft: boolean;
	createdBy: string;
	createdAt: string;
	updatedAt: string;
	/** Live roles in their order. */
	roles: EventRole[];
}

// ---------- who may do what ----------

/**
 * May these roles add, edit, archive and staff an event of `team`? Coordinators and admins
 * (`events.all`): any team. A team lead (`events.manage` and a `<team>:lead` role): only their
 * own team. AV has no lead, so AV events are the coordinators'. Never a role-name compare.
 */
export function mayManageEvent(roles: readonly AnyRole[], team: TeamId): boolean {
	if (can(roles, 'events.all')) return true;
	return can(roles, 'events.manage') && leadTeamsOf(roles).includes(team);
}

/** The teams whose events a manager may add (Youth social only while the setting is on). */
export function manageableTeams(roles: readonly AnyRole[], youthOn: boolean): TeamId[] {
	return activeTeamIds().filter((t) => (youthOn || t !== 'youth') && mayManageEvent(roles, t));
}

/**
 * The teams whose events a reader sees: every team for `events.all`, otherwise the teams the
 * person is on (their team roles, which already drop youth while the setting is off).
 */
export function readableTeams(roles: readonly AnyRole[], youthOn: boolean): TeamId[] {
	if (can(roles, 'events.all') || can(roles, 'events.view.all'))
		return knownTeamIds().filter((t) => youthOn || t !== 'youth');
	if (!can(roles, 'events.read')) return [];
	const mine = new Set(roles.map((r) => parseTeamRole(r)?.team).filter(Boolean) as TeamId[]);
	return knownTeamIds().filter((t) => mine.has(t) && (youthOn || t !== 'youth'));
}

// ---------- an event shared between teams ----------

// An event belongs to the team that started it (`team`), and is shared with every team that has a
// job on it (docs/FLEXIBLE-SERVICES-PLAN.md decision 3): a Christmas Eve with AV's sound and
// Creative's photographs is one event both teams see. Any leader may change the shared parts (name,
// day, time, place, notes); each team's leaders change only their own team's roles. Youth social
// events stay their leaders' alone.

/** The team a role belongs to: its job's, else (a role of its own) the event's. */
export function roleTeam(home: TeamId, jobKey: string | null): TeamId {
	const team = jobKey ? jobRecord(jobKey)?.team : undefined;
	return team && knownTeamIds().includes(team) ? (team as TeamId) : home;
}

type Shared = { team: TeamId; roles: readonly { jobKey: string | null }[] };

/** Every team on an event: the one that started it first, then those with a job on it. */
export function eventTeams(e: Shared): TeamId[] {
	const on = new Set(e.roles.map((r) => roleTeam(e.team, r.jobKey)));
	return [e.team, ...knownTeamIds().filter((t) => t !== e.team && on.has(t))];
}

/** "AV Team", "AV Team and Creative". */
export function teamsWords(e: Shared): string {
	const names = eventTeams(e).map((t) => TEAM_LABELS[t]);
	return names.length < 2
		? (names[0] ?? '')
		: `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Whether any of these teams is on the event. */
export const onTeams = (e: Shared, teams: readonly TeamId[]): boolean =>
	eventTeams(e).some((t) => teams.includes(t));

/**
 * May these roles open an event among the leaders' events and change its shared parts? Any leader
 * who manages events; a Youth social event only its own. A leader of a team added in the hub: their
 * own team's events only (`teamReach`).
 */
export function mayEditEvent(roles: readonly AnyRole[], home: TeamId): boolean {
	return mayManageEvent(roles, home) || (home !== 'youth' && reachesAll(roles, 'events.manage'));
}

// ---------- counts and views ----------

/** Anything with roles that have needs and live places (the server event or a page copy). */
type Crew = { roles: readonly { needs: number; places: readonly unknown[] }[] };

export const placesNeeded = (e: Crew) => e.roles.reduce((n, r) => n + r.needs, 0);
export const placesFilled = (e: Crew) =>
	e.roles.reduce((n, r) => n + Math.min(r.places.length, r.needs), 0);
export const placesOpen = (e: Crew) => placesNeeded(e) - placesFilled(e);
export const roleOpen = (r: Pick<EventRole, 'needs' | 'places'>) =>
	Math.max(0, r.needs - r.places.length);

/** "4 of 6 filled", "All 3 filled", "No crew yet". */
export function crewWords(e: Crew): string {
	const need = placesNeeded(e);
	if (!need) return 'No crew yet';
	const have = placesFilled(e);
	return have >= need ? `All ${need} filled` : `${have} of ${need} filled`;
}

/** "2 places open", "1 place open", "Full". */
export function openWords(e: Crew): string {
	const n = placesOpen(e);
	return n === 0 ? 'Full' : `${n} ${n === 1 ? 'place' : 'places'} open`;
}

export const isPast = (e: Pick<HubEvent, 'date'>, today: string) => e.date < today;
export const isClosed = (e: Pick<HubEvent, 'date' | 'status'>, today: string) =>
	e.status !== 'open' || isPast(e, today);

/** The roles this person holds on an event. */
export const rolesOf = (e: Pick<HubEvent, 'roles'>, person: string): EventRole[] =>
	person ? e.roles.filter((r) => r.places.some((p) => p.person === person)) : [];

export interface EventViews {
	upcoming: HubEvent[];
	mine: HubEvent[];
	past: HubEvent[];
}

const byDate = (a: HubEvent, b: HubEvent) =>
	a.date.localeCompare(b.date) || a.start.localeCompare(b.start);

/**
 * The three tabs. Upcoming: open and not past, soonest first. Mine: the person's places on
 * events still to come. Past: past, newest first. Archived events are in none of them.
 */
export function eventViews(all: HubEvent[], person: string, today: string): EventViews {
	// A draft is never in a team view, whatever the caller passed in.
	const live = all.filter((e) => e.status === 'open' && !e.draft);
	const ahead = live.filter((e) => !isPast(e, today)).sort(byDate);
	return {
		upcoming: ahead,
		mine: ahead.filter((e) => rolesOf(e, person).length > 0),
		past: live.filter((e) => isPast(e, today)).sort((a, b) => byDate(b, a))
	};
}

export function eventTimeWords(e: Pick<HubEvent, 'start' | 'endTime'>): string {
	return e.endTime ? `${clockWords(e.start)} to ${clockWords(e.endTime)}` : clockWords(e.start);
}

export const teamWords = (t: TeamId) => TEAM_LABELS[t];

// ---------- form checking ----------

export interface EventRoleInput {
	/** An existing role's id, or '' for a new one. */
	id: string;
	name: string;
	needs: number;
	jobKey: EventJobKey | null;
}

export interface EventInput {
	team: TeamId;
	title: string;
	date: string;
	start: string;
	endTime: string | null;
	place: string;
	placeId?: string;
	notes: string;
	roles: EventRoleInput[];
	/** true: Save draft; false: Publish; undefined: a new event is published, a saved one keeps its state. */
	draft?: boolean;
}

export type EventProblem =
	| 'team'
	| 'title'
	| 'title-long'
	| 'date'
	| 'start'
	| 'end'
	| 'place-long'
	| 'place'
	| 'notes-long'
	| 'roles-many'
	| 'role-name'
	| 'role-needs'
	| 'role-job';

export const EVENT_PROBLEM_WORDS: Record<EventProblem, string> = {
	team: 'Pick the team this event is for.',
	title: 'Give the event a short title.',
	'title-long': 'Keep the title under 120 letters.',
	date: 'Pick the day of the event.',
	start: 'Add a start time.',
	end: 'The end time has to be after the start.',
	'place-long': 'Keep the room under 120 letters.',
	place: 'Pick a place from the list.',
	'notes-long': 'Keep the notes under 2000 letters.',
	'roles-many': `An event can have up to ${MAX_ROLES} roles.`,
	'role-name': 'Every role needs a short name, like Sound or Keys.',
	'role-needs': `How many for each role? A number from 1 to ${MAX_NEEDS}.`,
	'role-job': 'Pick a job from the list, or none.'
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const flat = (v: unknown) =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim();

/**
 * Checks a manager's form. `allowed` is the teams this person may choose (manageableTeams).
 * Roles come as parallel lists `roleId`, `roleName`, `roleNeeds`, `roleJob`; a row with no
 * name and no id is a blank line and is skipped. Never throws; the first problem comes back.
 */
export function cleanEventInput(
	raw: {
		get(k: string): unknown;
		getAll(k: string): unknown[];
	},
	allowed: readonly TeamId[]
): { ok: true; input: EventInput } | { ok: false; problem: EventProblem } {
	const team = String(raw.get('team') ?? '');
	if (!allowed.includes(team as TeamId)) return { ok: false, problem: 'team' };
	const title = flat(raw.get('title'));
	if (!title) return { ok: false, problem: 'title' };
	if (title.length > 120) return { ok: false, problem: 'title-long' };
	const date = String(raw.get('date') ?? '').trim();
	if (!validDate(date)) return { ok: false, problem: 'date' };
	const start = String(raw.get('start') ?? '').trim();
	if (!TIME.test(start)) return { ok: false, problem: 'start' };
	const endRaw = String(raw.get('endTime') ?? '').trim();
	if (endRaw && (!TIME.test(endRaw) || endRaw <= start)) return { ok: false, problem: 'end' };
	// A saved place by its id, or ("other", and any older form) the words typed once.
	const picked = String(raw.get('placeId') ?? '').trim();
	let placeId = '';
	let place = flat(raw.get('place'));
	if (picked && picked !== 'other') {
		const saved = catalog().places.find((p) => p.id === picked);
		if (!saved) return { ok: false, problem: 'place' };
		placeId = saved.id;
		place = saved.name;
	}
	if (place.length > 120) return { ok: false, problem: 'place-long' };
	const notes = String(raw.get('notes') ?? '')
		.replace(/\r\n/g, '\n')
		.trim();
	if (notes.length > 2000) return { ok: false, problem: 'notes-long' };

	const ids = raw.getAll('roleId').map((v) => String(v ?? '').trim());
	const names = raw.getAll('roleName').map(flat);
	const needs = raw.getAll('roleNeeds').map((v) => String(v ?? '').trim());
	const jobs = raw.getAll('roleJob').map((v) => String(v ?? '').trim());
	const roles: EventRoleInput[] = [];
	for (let i = 0; i < names.length; i++) {
		const id = ids[i] ?? '';
		const name = names[i];
		if (!name && !id) continue;
		if (!name || name.length > 60) return { ok: false, problem: 'role-name' };
		const n = Number(needs[i] || '1');
		if (!Number.isInteger(n) || n < 1 || n > MAX_NEEDS) return { ok: false, problem: 'role-needs' };
		const job = jobs[i] ?? '';
		if (job && jobRecord(job)?.key !== job) return { ok: false, problem: 'role-job' };
		roles.push({ id, name, needs: n, jobKey: job || null });
	}
	if (roles.length > MAX_ROLES) return { ok: false, problem: 'roles-many' };
	return {
		ok: true,
		input: {
			team: team as TeamId,
			title,
			date,
			start,
			endTime: endRaw || null,
			place,
			placeId,
			notes,
			roles,
			draft:
				raw.get('intent') === 'draft' ? true : raw.get('intent') === 'publish' ? false : undefined
		}
	};
}

// ---------- duration chips and copying ----------

/** The chips beside "Ends": minutes after the start (All day is separate, ALL_DAY). */
export const DURATION_CHIPS = [
	{ label: '1h', minutes: 60 },
	{ label: '2h', minutes: 120 },
	{ label: '3h', minutes: 180 }
] as const;

/**
 * The end time for a start plus some minutes, as "HH:MM". Never past the end of the day: a
 * start late in the evening ends at 23:59 (the form needs the end after the start). Null when
 * the start is not a time, or is already 23:59.
 */
export function endAfter(start: string, minutes: number): string | null {
	if (!TIME.test(start)) return null;
	const from = Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
	const to = Math.min(from + minutes, 23 * 60 + 59);
	if (to <= from) return null;
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${pad(Math.floor(to / 60))}:${pad(to % 60)}`;
}

/** "All day": 00:00 to 23:59. */
export const ALL_DAY = { start: '00:00', end: '23:59' } as const;

/**
 * A copy of an event on a new day: the same words, times and roles with their counts, no ids
 * (so the roles are new) and nobody on them. The copy is a draft: it is never published by
 * the copy itself.
 */
export function copyInput(e: HubEvent, date: string): EventInput {
	return {
		team: e.team,
		title: e.title,
		date,
		start: e.start,
		endTime: e.endTime,
		place: e.place,
		placeId: e.placeId,
		notes: e.notes,
		roles: e.roles.map((r) => ({ id: '', name: r.name, needs: r.needs, jobKey: r.jobKey })),
		draft: true
	};
}

// ---------- starting an event from something ----------

/** One line of "The jobs it needs" before it is saved. */
export interface RoleDraft {
	name: string;
	needs: number;
	jobKey: EventJobKey | null;
}

/**
 * A service type's jobs and counts as they stand on a date, in the catalogue's order. Jobs no
 * longer used are left out.
 */
export function typeRoles(cat: Catalog, type: string, date: string): RoleDraft[] {
	return cat.jobs.flatMap((j) => {
		const need = needOn(cat, type, j.key, date);
		return need > 0 && !j.retired
			? [{ name: j.name, needs: Math.min(need, MAX_NEEDS), jobKey: j.key }]
			: [];
	});
}

/**
 * A past event's roles for a new one. A role tied to a job no longer used keeps its name and
 * count, open to anyone on the team.
 */
export function eventRoleDrafts(cat: Catalog, roles: readonly RoleDraft[]): RoleDraft[] {
	const live = new Set(cat.jobs.filter((j) => !j.retired).map((j) => j.key));
	return roles.map((r) => ({
		name: r.name,
		needs: r.needs,
		jobKey: r.jobKey && live.has(r.jobKey) ? r.jobKey : null
	}));
}

/**
 * A service's start ("9:30", "1:00" or "17:00", the church's own clock) as a time field takes
 * it; '' when it is not a time. Services start from 7 am, so an earlier hour is the afternoon.
 */
export function timeField(value: string | null | undefined): string {
	const m = /^(\d{1,2}):([0-5]\d)/.exec((value ?? '').trim());
	if (!m) return '';
	const h = Number(m[1]) < 7 ? Number(m[1]) + 12 : Number(m[1]);
	const at = hubTime(`${h}:${m[2]}`);
	return at ? at.padStart(5, '0') : '';
}
