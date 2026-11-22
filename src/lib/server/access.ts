// Who may sign in and what they may see. Pure functions, so the rules are tested
// without Better Auth or D1. Data decides everything: the Roster status, Setup C10
// (coordinators) and the ADMIN_EMAILS secret.
import type { Person } from '#lib/rota-types.js';

import { can, type AnyRole, type Capability, type Role } from '#lib/capabilities.js';
export * from '#lib/capabilities.js';

/** Higher includes lower: an admin can do everything a coordinator can. */
const RANK: Record<Role, number> = { volunteer: 0, coordinator: 1, admin: 2 };

export function atLeast(role: Role | null | undefined, needed: Role): boolean {
	return !!role && RANK[role] >= RANK[needed];
}

/** Only people on the Roster with status "On rota" may sign in. */
export function isEligible(person: Pick<Person, 'status' | 'email'> | null | undefined): boolean {
	return (
		!!person && person.status.trim().toLowerCase() === 'on rota' && person.email.trim().length > 0
	);
}

/** Setup C10 text ("Nathan, Josh and Jess") to lower-case rota names. */
export function parseCoordinators(text: string | null | undefined): string[] {
	return (text ?? '')
		.split(/,|&|\band\b|\n/i)
		.map((s) => s.trim().toLowerCase())
		.filter(Boolean);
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

/** Normalise what someone typed into the email box; null if it is not an email. */
export function cleanEmail(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const email = raw.trim().toLowerCase();
	if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
	return email;
}

/** Only same-site paths may be a "next" target after sign-in (no open redirects). */
export function safeNext(raw: string | null | undefined, fallback = '/my'): string {
	if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
		return fallback;
	}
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
export function guardCan(viewer: Viewer, capability: Capability, url: URL): GuardResult {
	if (!viewer.role) return guard(viewer, 'volunteer', url);
	return can(viewer.roles ?? [viewer.role], capability) ? { ok: true } : { ok: false, status: 403 };
}
