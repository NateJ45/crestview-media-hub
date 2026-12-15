// Who may sign in and what they may see. Pure functions, so the rules are tested
// without Better Auth or D1. Data decides everything: the Roster status, Setup C10
// (coordinators) and the ADMIN_EMAILS secret.
import type { Person } from '#lib/rota-types.js';
import { splitCoordinators } from '#lib/coordinators.js';
import {
	teamRolesFor,
	teamRoleOf,
	teamRolesFromGrants,
	teamsFor,
	type StoredTeam,
	type TeamsInput
} from '#lib/teams.js';

import {
	can,
	mayLead,
	isGrantRole,
	rolesOf,
	type AnyRole,
	type Capability,
	type GrantRole,
	type Role
} from '#lib/capabilities.js';
export * from '#lib/capabilities.js';
import { guestLanding } from '#lib/landing.js';

/** Higher includes lower: an admin can do everything a coordinator can. */
/** A guest (off the rota, in by a grant only) ranks below a volunteer: no team area. */
const RANK: Record<Role, number> = { guest: -1, volunteer: 0, coordinator: 1, admin: 2 };

export function atLeast(role: Role | null | undefined, needed: Role): boolean {
	return !!role && RANK[role] >= RANK[needed];
}

/**
 * On the Roster with status "On rota" and a way to reach them: an email of their own, or (contract
 * 1.12) a Guardian who signs in for them. See accessFor for the rest.
 */
export function isEligible(
	person: (Pick<Person, 'status' | 'email'> & { guardian?: string }) | null | undefined
): boolean {
	return (
		!!person &&
		person.status.trim().toLowerCase() === 'on rota' &&
		(person.email.trim().length > 0 || (person.guardian ?? '').trim().length > 0)
	);
}

/** Setup C10 text ("Nathan, Josh and Leslie") to lower-case rota names. */
export function parseCoordinators(text: string | null | undefined): string[] {
	return splitCoordinators(text).map((s) => s.toLowerCase());
}

/** ADMIN_EMAILS secret (comma or space separated) to lower-case emails. */
export function parseEmails(text: string | null | undefined): string[] {
	return (text ?? '')
		.split(/[\s,;]+/)
		.map((s) => s.trim().toLowerCase())
		.filter(Boolean);
}

export function roleFor(
	person: Pick<Person, 'rota' | 'email'>,
	coordinatorsText: string | null | undefined,
	adminEmailsText: string | null | undefined
): Role {
	if (parseEmails(adminEmailsText).includes(person.email.trim().toLowerCase())) return 'admin';
	if (parseCoordinators(coordinatorsText).includes(person.rota.trim().toLowerCase())) {
		return 'coordinator';
	}
	return 'volunteer';
}

export interface AccessInput {
	/** The address signing in (or the session's user email). */
	email: string;
	/** Their Roster row, matched by email; null when they are not on the Roster at all. */
	person:
		| (Pick<Person, 'rota' | 'email' | 'status'> & {
				creativeRota?: boolean;
				bandRota?: boolean;
				guardian?: string;
		  })
		| null;
	/** Setup C10 text. */
	coordinatorsText: string | null | undefined;
	/** The ADMIN_EMAILS secret. */
	adminEmailsText: string | null | undefined;
	/** Live grants for this person (by rota name or email; by email only off the Roster). */
	grants: readonly GrantRole[];
	/** The name an admin typed when adding someone off the Roster (role_grants.name). */
	grantName?: string | null;
	/** Live stored team rows (team_members) for this person; same matching as grants. */
	teamRows?: readonly StoredTeam[];
	/** Training row and schedule rows for derived AV and Creative membership (teams.ts). */
	teamTraining?: TeamsInput['training'];
	teamServices?: TeamsInput['services'];
	/** Today, yyyy-MM-dd, for the 26-week window. Missing = nothing derived from the schedule. */
	today?: string;
	/** The hub's Youth account setting; youth:* team roles are dropped while it is off. */
	youthOn?: boolean;
	/** Rota names of this person's live linked children (the guardian links). A person with none of
	 *  their own access but live links is a guardian-only sign-in (Access.guardianOnly). */
	children?: readonly string[];
	/**
	 * Compute a linked CHILD's access from their own Roster row, for a guardian who is looking at
	 * their hub: the row is taken as given (it has no email of their own), admin and Setup C10 never
	 * apply (a child holds no leader power through a guardian), no grants.
	 */
	viaGuardian?: boolean;
}

export interface Access {
	/** What the hub calls them: the Roster name, or the name given on the Roles screen. */
	name: string;
	role: Role;
	roles: AnyRole[];
	/**
	 * On a rota: Roster C On rota (AV) or the Creative rota (Roster S, or the hub's own with
	 * the hub's Creative rota). Has Sundays, sees the team area. Not "on the AV rota": ask `onAvRota`.
	 */
	onRota: boolean;
	/** Rota names of their live linked children (a guardian). Missing = none. */
	children?: string[];
	/** Signed in only as a guardian: no Sundays or powers of their own (role 'guest', no roles). */
	guardianOnly?: boolean;
}

/** A tidy name from an address when nobody gave one ("pat.smith@..." to "Pat.smith"). */
function nameFromEmail(email: string): string {
	const local = email.split('@')[0] || email;
	return local.charAt(0).toUpperCase() + local.slice(1);
}

/**
 * Team roles for someone: stored rows, derived AV and Creative, and old grants translated.
 * The grant translation (`teamRolesFromGrants`) is the fallback for the five old grants
 * (worship, worshipLead, creativeLead, youthCreator, youthApprover) while their role_grants rows
 * are still live. It goes after the release that carries scripts/teams-migrate.mjs, once the
 * rows are copied into team_members and archived (docs/TEAMS-PLAN.md step 6).
 */
function teamRolesOf(
	i: AccessInput,
	rota: string,
	grants: readonly GrantRole[],
	creativeRota = false,
	base: Role | null = null,
	bandRota = false
) {
	const memberships = teamsFor({
		rota,
		stored: [...(i.teamRows ?? []), ...teamRolesFromGrants(grants)],
		training: i.teamTraining ?? null,
		services: i.today ? (i.teamServices ?? []) : [],
		today: i.today ?? '',
		creativeRota,
		bandRota,
		avRota: !!rota && !!i.person && onAvRota(i.person)
	});
	const roles = teamRolesFor(memberships, { youthOn: !!i.youthOn });
	// The AV capabilities (gear, help cards, checklists, This Sunday, swaps) ride on av:member
	// since slice 5 of docs/TEAM-AUDIENCES-PLAN.md. Someone off the rota (guest: church staff, an
	// editor) never had them, so an old AV Training mark must not hand them back: stricter or equal.
	return base === 'guest' ? roles.filter((r) => r !== 'av:member') : roles;
}

/** On the AV rota: Roster column C says On rota (the AV meaning of "On rota", whatever else counts). */
export function onAvRota(person: Pick<Person, 'status'> | null | undefined): boolean {
	return !!person && person.status.trim().toLowerCase() === 'on rota';
}

/**
 * The grants that stay in `roles`: editor and viewer. The five old team grants are handed out as
 * their team role instead (`teamRolesOf`), so the youth ones respect the Youth account setting.
 * Stricter than before step 6, on purpose: an old `youthCreator` or `youthApprover` grant used
 * to reach `social.youth.make`, `teams.lead`, `notices.read` and tours even while the switch was
 * off (the raw string sat in the rows). Now it holds no role at all until the switch is on. Nobody
 * holds one today (spec: social-youth.spec.ts).
 */
const keep = (grants: readonly GrantRole[]) => grants.filter((g) => !teamRoleOf(g));

/**
 * The one rule for who may sign in, decided again on every request. In: Roster people who
 * are On rota, anyone Setup C10 names (whatever their Roster status), ADMIN_EMAILS, and
 * anyone with a live grant (editor or church staff), on the Roster or not. Everyone else:
 * null, and the sign-in form answers exactly as it does for a known address.
 */
export function accessFor(i: AccessInput): Access | null {
	if (i.viaGuardian) return childAccess(i);
	const email = i.email.trim().toLowerCase();
	if (!email) return null;
	const children = [...(i.children ?? [])];
	const kids = children.length ? { children } : {};
	const admin = parseEmails(i.adminEmailsText).includes(email);
	const grants = i.grants.filter(isGrantRole);
	const p = i.person && i.person.email.trim().toLowerCase() === email ? i.person : null;
	if (p) {
		const onRota = isEligible(p);
		// Roster S "Creative rota" (contract 1.10): a person on either rota is a volunteer.
		const creative = !!p.creativeRota && p.email.trim().length > 0;
		// The worship band rota (hub only): a band-only person is a volunteer of the worship team.
		// Only the team role differs: av:member (the AV Sunday items) comes from the AV rota alone.
		const band = !!p.bandRota && p.email.trim().length > 0;
		const coordinator = parseCoordinators(i.coordinatorsText).includes(p.rota.trim().toLowerCase());
		const role: Role = admin
			? 'admin'
			: coordinator
				? 'coordinator'
				: onRota || creative || band
					? 'volunteer'
					: 'guest';
		if (role === 'guest' && grants.length === 0 && !i.teamRows?.length) {
			// Not on the rota (or no email), but a guardian: sign in for their children only.
			return children.length ? guardianOnly(p.rota, children) : null;
		}
		return {
			name: p.rota,
			role,
			roles: rolesOf(role, keep(grants), teamRolesOf(i, p.rota, grants, creative, role, band)),
			// Either rota (step 8 of docs/CREATIVE-SPLIT-PLAN.md): a Creative-only person is on the rota.
			onRota: onRota || creative || band,
			...kids
		};
	}
	const role: Role | null = admin ? 'admin' : grants.length || i.teamRows?.length ? 'guest' : null;
	const name = i.grantName?.trim() || nameFromEmail(email);
	// Off the Roster, no grant, no team: a live link makes them a guardian (guardian-only access).
	if (!role) return children.length ? guardianOnly(name, children) : null;
	// Off the Roster nothing is derived: only stored rows and translated grants count.
	return {
		name,
		role,
		roles: rolesOf(role, keep(grants), teamRolesOf(i, '', grants, false, role)),
		onRota: false,
		...kids
	};
}

/** A guardian with nothing of their own: no Sundays, no roles. The viewer looks at a child's hub. */
function guardianOnly(name: string, children: string[]): Access {
	return { name, role: 'guest', roles: [], onRota: false, children, guardianOnly: true };
}

/**
 * A linked child's access, for a guardian looking at their hub: their own Roster row (no email of
 * their own, so it is taken as given), a volunteer if On rota (the guardian counts as their way
 * in, `isEligible`), team roles from their own row only. Never admin, never a Setup C10 leader,
 * no grants: whatever the child's name is on the Roster, looking at their hub gives no leader power.
 */
function childAccess(i: AccessInput): Access | null {
	const p = i.person;
	if (!p) return null;
	const onRota = isEligible(p);
	const creative = !!p.creativeRota;
	const band = !!p.bandRota;
	if (!onRota && !creative && !band) return null;
	return {
		name: p.rota,
		role: 'volunteer',
		roles: rolesOf('volunteer', [], teamRolesOf(i, p.rota, [], creative, 'volunteer', band)),
		onRota: onRota || creative || band
	};
}

/** Where someone lands after signing in, when no "next" page was asked for. */
export function landingFor(access: Pick<Access, 'role' | 'roles'>): string {
	// A band-only volunteer (worship team, no AV or Creative team): the Worship workspace.
	if (
		access.role === 'volunteer' &&
		access.roles.includes('worship:member') &&
		!access.roles.some((r) => r === 'av:member' || r.startsWith('creative:'))
	)
		return '/worship-team';
	if (access.role !== 'guest') return '/my';
	return guestLanding(access.roles);
}

/**
 * Where a leader lands after signing in (flow audit package 5, decided 2026-12-11): their team's
 * Needs you. AV leaders (and admins) land on the Leaders overview, which shows All teams when
 * they lead more than one; a Creative-only leader on the Creative desk; a worship-only leader on
 * the Worship home, whose first block is the Worship Needs you. Null for everyone else, and for
 * people off the rota (role guest), whose door stays `landingFor`. Their own Sundays stay one
 * tap away on /my.
 */
export function leaderLandingFor(access: Pick<Access, 'role' | 'roles'>): string | null {
	if (access.role === 'guest') return null;
	if (mayLead(access.roles, 'av') && can(access.roles, 'rota.read', 'av')) return '/admin';
	if (mayLead(access.roles, 'creative') && can(access.roles, 'rota.read', 'creative'))
		return '/admin/creative';
	if (mayLead(access.roles, 'worship') && can(access.roles, 'band.manage')) return '/worship-team';
	return null;
}

/** The door after sign-in when no page was asked for (`/start`): a leader's Needs you, else home. */
export function startFor(access: Pick<Access, 'role' | 'roles'>): string {
	return leaderLandingFor(access) ?? landingFor(access);
}

/** Normalise what someone typed into the email box; null if it is not an email. */
export function cleanEmail(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const email = raw.trim().toLowerCase();
	if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
	return email;
}

/** Only same-site paths may be a "next" target after sign-in (no open redirects). */
export function safeNext(raw: string | null | undefined, fallback = '/my'): string {
	if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
		return fallback;
	}
	// Browsers drop tabs and newlines from a URL, so "/<tab>/host" would leave the site.
	if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
	if (raw.startsWith('/api/') || raw.startsWith('/sign-in')) return fallback;
	return raw;
}

export interface Viewer {
	role: Role | null;
	/** Base role plus granted roles (role_grants). Missing = the base role alone. */
	roles?: readonly AnyRole[];
}

export type GuardResult =
	{ ok: true } | { ok: false; status: 303; location: string } | { ok: false; status: 403 };

/** The rule behind every (team) and (admin) layout: who gets in, who is sent to sign in. */
export function guard(viewer: Viewer, needed: Role, url: URL): GuardResult {
	if (!viewer.role) {
		const next = url.pathname + url.search;
		return { ok: false, status: 303, location: `/sign-in?next=${encodeURIComponent(next)}` };
	}
	return atLeast(viewer.role, needed) ? { ok: true } : { ok: false, status: 403 };
}

/** Like `guard`, for a capability: no session = sign in; signed in without it = 403. */
export function guardCan(
	viewer: Viewer,
	capability: Capability,
	url: URL,
	team?: string
): GuardResult {
	if (!viewer.role) return guard(viewer, 'volunteer', url);
	return can(viewer.roles ?? [viewer.role], capability, team)
		? { ok: true }
		: { ok: false, status: 403 };
}
