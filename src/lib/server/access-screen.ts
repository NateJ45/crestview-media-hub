// What /admin/people/roles shows since the 2026-12-10 rethink: ONE row per person, every
// place they hold (AV, Creative, Worship, Youth, Editor, Church staff) on that row, so an
// admin changes a person where the person is. Pure: the Roster, the AV leaders, ADMIN_EMAILS,
// the grants, the team rows (teamsScreen, admin view) and sign-in times in, rows out.
// Nothing here writes; the page's `set` action resolves a row from this same list and calls
// the existing writers (av-access.ts, team-admin.ts, role-grants.ts).
import type { Person } from '#lib/rota-types.js';
import { knownTeamIds, type TeamId, type TeamLevel } from '#lib/teams.js';
import { isEligible, parseEmails } from './access.js';
import type { AvLeader } from './av-access.js';
import type { Grant } from './role-grants.js';
import type { TeamPersonRow } from './teams-screen.js';

const norm = (s: string) => s.trim().toLowerCase();

/** What a team select shows: not on it, a member, or a leader. */
export type Place = 'none' | 'member' | 'lead';
/** The two grants given on this screen (Editor, Church staff). */
export const EXTRA_ROLES = ['editor', 'viewer', 'pastor'] as const;
export type ExtraRole = (typeof EXTRA_ROLES)[number];
export const isExtraRole = (v: unknown): v is ExtraRole => EXTRA_ROLES.includes(v as ExtraRole);

export interface TeamPlace {
	place: Place;
	/** The rota puts them on it (Training tab, schedule, Creative or band rota): Member is the
	 *  least this can be, and "Not on it" is not offered. */
	floor: boolean;
	/** Where the floor comes from, in words. */
	from: string[];
	/** The stored team row behind it (what setLevel and removeMember take), or null. */
	storedId: number | null;
	storedLevel: TeamLevel | null;
}

export interface AccessRow {
	/** `rota:<name>` (lower case) or `email:<address>`: what the page posts back. */
	key: string;
	name: string;
	/** An off-Roster person's address (admins only see this screen); empty for the Roster. */
	email: string;
	onRoster: boolean;
	/** On rota now (a Roster person who is not may still be a leader or hold a role). */
	onRota: boolean;
	/** Named in ADMIN_EMAILS: shown, never changed here (it is a secret). */
	admin: boolean;
	/** Their row on the AV leaders list, or null. */
	leaderId: number | null;
	teams: Record<TeamId, TeamPlace>;
	/** The live grant id for each extra role they hold. */
	extras: Partial<Record<ExtraRole, number>>;
	/** Older grants (worship, Creative leader, youth strings) still live: shown with Take away. */
	legacy: { id: number; role: Grant['role'] }[];
	lastSignIn: string | null;
}

export interface AccessInput {
	people: readonly Person[];
	leaders: readonly AvLeader[];
	adminEmailsText: string | null | undefined;
	grants: readonly Grant[];
	/** teamsScreen(..., { mode: 'admin' }). */
	teamRows: readonly TeamPersonRow[];
	signIns: ReadonlyMap<string, string>;
}

/** Every team, nobody on it. */
export function emptyTeams(): Record<TeamId, TeamPlace> {
	const none = (): TeamPlace => ({
		place: 'none',
		floor: false,
		from: [],
		storedId: null,
		storedLevel: null
	});
	return Object.fromEntries(knownTeamIds().map((t) => [t, none()]));
}

export function accessScreen(i: AccessInput): AccessRow[] {
	const admins = parseEmails(i.adminEmailsText);
	const byRota = new Map(i.people.map((p) => [norm(p.rota), p]));
	const byEmail = new Map(i.people.filter((p) => p.email.trim()).map((p) => [norm(p.email), p]));
	const leaderOf = new Map(i.leaders.map((l) => [norm(l.rota), l.id]));
	const rows = new Map<string, AccessRow>();

	const rosterRow = (p: Person): AccessRow => {
		const key = `rota:${norm(p.rota)}`;
		let row = rows.get(key);
		if (!row) {
			row = {
				key,
				name: p.rota,
				email: '',
				onRoster: true,
				onRota: isEligible(p),
				admin: !!p.email.trim() && admins.includes(norm(p.email)),
				leaderId: leaderOf.get(norm(p.rota)) ?? null,
				teams: emptyTeams(),
				extras: {},
				legacy: [],
				lastSignIn: p.email.trim() ? (i.signIns.get(norm(p.email)) ?? null) : null
			};
			rows.set(key, row);
		}
		return row;
	};
	const offRow = (email: string, name: string | null): AccessRow => {
		const key = `email:${norm(email)}`;
		let row = rows.get(key);
		if (!row) {
			row = {
				key,
				name: name?.trim() || email,
				email: norm(email),
				onRoster: false,
				onRota: false,
				admin: admins.includes(norm(email)),
				leaderId: null,
				teams: emptyTeams(),
				extras: {},
				legacy: [],
				lastSignIn: i.signIns.get(norm(email)) ?? null
			};
			rows.set(key, row);
		} else if (name?.trim() && row.name === row.email) {
			row.name = name.trim();
		}
		return row;
	};

	// Everyone who can sign in on the Roster, plus Roster people an admin or leader list names.
	for (const p of i.people) {
		const admin = !!p.email.trim() && admins.includes(norm(p.email));
		if (isEligible(p) || admin || leaderOf.has(norm(p.rota))) rosterRow(p);
	}

	// Teams: derived (the floor) and stored rows.
	for (const t of i.teamRows) {
		const row = t.onRoster
			? (() => {
					const p = byRota.get(t.key.slice(5));
					return p ? rosterRow(p) : null;
				})()
			: offRow(t.sub || t.key.replace(/^email:/, ''), t.name);
		if (!row) continue;
		for (const c of t.teams) {
			row.teams[c.team] = {
				place: c.level === 'lead' ? 'lead' : 'member',
				floor: c.derivedFrom.length > 0,
				from: c.derivedFrom,
				storedId: c.stored?.id ?? null,
				storedLevel: c.stored?.level ?? null
			};
		}
	}

	// Live grants: Editor and Church staff as switches, older strings as their own chips.
	for (const g of i.grants) {
		if (g.revokedAt) continue;
		const p = g.kind === 'rota' ? byRota.get(norm(g.subject)) : byEmail.get(norm(g.subject));
		const row = p ? rosterRow(p) : g.kind === 'email' ? offRow(g.subject, g.name ?? null) : null;
		if (!row) continue;
		if (isExtraRole(g.role)) row.extras[g.role] ??= g.id;
		else row.legacy.push({ id: g.id, role: g.role });
	}

	// AV: the leaders list is AV's leader level (team_members holds no AV lead).
	for (const row of rows.values()) {
		if (row.leaderId !== null) row.teams.av = { ...row.teams.av, place: 'lead' };
	}

	const weight = (r: AccessRow) =>
		r.admin || r.leaderId !== null || knownTeamIds().some((t) => r.teams[t]?.place === 'lead')
			? 0
			: 1;
	return [...rows.values()].sort(
		(a, b) =>
			weight(a) - weight(b) ||
			Number(!a.onRoster) - Number(!b.onRoster) ||
			a.name.localeCompare(b.name)
	);
}

/** True when the row leads anything: AV (the leaders list) or a team. */
export const isLeaderRow = (r: AccessRow) =>
	r.leaderId !== null || knownTeamIds().some((t) => r.teams[t]?.place === 'lead');
