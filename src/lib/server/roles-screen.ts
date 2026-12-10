// What /admin/people/roles shows, as one pure function over the Roster, Setup C10,
// ADMIN_EMAILS and role_grants, so the rules are tested without a page.
import type { Person } from '#lib/rota-types.js';
import { cleanEmail, isEligible, isGrantRole, parseCoordinators, parseEmails } from './access.js';
import { toIso } from './admin-data.js';
import { listPeople } from './db.js';
import { grantRole, type Grant } from './role-grants.js';

export interface ScreenPerson {
	rota: string;
	/** Role from the Sheet or the ADMIN_EMAILS secret (shown, not changed here). */
	sheet: 'admin' | 'coordinator' | null;
	/** On rota on the Roster. A coordinator may be listed while not on the rota just now. */
	onRota: boolean;
	/** When they last used the hub (their newest session), or null if they never signed in. */
	lastSignIn: string | null;
}

export interface ScreenGrant {
	id: number;
	role: Grant['role'];
	/** The Roster name it belongs to, or the name typed for someone off the rota. */
	name: string | null;
	/** The email, for someone off the Roster (admins only see this screen). */
	email: string | null;
	/** Last sign-in of the person this belongs to (by email), or null. */
	lastSignIn: string | null;
	/** True when it belongs to nobody on the Roster: an off-rota person. */
	offRota: boolean;
	grantedBy: string;
	grantedAt: string;
	revokedBy: string | null;
	revokedAt: string | null;
}

const norm = (s: string) => s.trim().toLowerCase();

/**
 * When each account last used the hub, by lower-case email: its newest session, as an ISO time.
 * Times only; never a session id, address or device. An account with no session is absent.
 */
export async function signInTimes(db: D1Database): Promise<Map<string, string>> {
	const { results } = await db
		.prepare(
			`SELECT u.email AS email, MAX(s.updatedAt) AS seen
			 FROM "session" s JOIN "user" u ON u.id = s.userId GROUP BY u.email`
		)
		.all<{ email: string; seen: unknown }>();
	const out = new Map<string, string>();
	for (const r of results) {
		const at = toIso(r.seen);
		if (at) out.set(norm(r.email), at);
	}
	return out;
}

export function rolesScreen(
	people: Person[],
	coordinatorsText: string | null | undefined,
	adminEmailsText: string | null | undefined,
	grants: Grant[],
	signIns: ReadonlyMap<string, string> = new Map(),
	youthOn = false
) {
	const coordinators = parseCoordinators(coordinatorsText);
	const admins = parseEmails(adminEmailsText);
	const sheetRole = (p: Person): ScreenPerson['sheet'] =>
		p.email.trim() && admins.includes(norm(p.email))
			? 'admin'
			: coordinators.includes(norm(p.rota))
				? 'coordinator'
				: null;
	// On rota, plus anyone Setup C10 or ADMIN_EMAILS names, whatever their Roster status.
	const listed = people
		.filter((p) => isEligible(p) || sheetRole(p))
		.map((p) => ({
			rota: p.rota,
			sheet: sheetRole(p),
			onRota: isEligible(p),
			lastSignIn: signIns.get(norm(p.email)) ?? null
		}));

	const byRota = new Map(people.map((p) => [norm(p.rota), p.rota]));
	const byEmail = new Map(people.filter((p) => p.email.trim()).map((p) => [norm(p.email), p.rota]));
	const emailOf = new Map(people.map((p) => [norm(p.rota), p.email]));
	const out: ScreenGrant[] = grants.map((g) => {
		const roster = g.kind === 'rota' ? byRota.get(g.subject) : byEmail.get(g.subject);
		const email = g.kind === 'email' ? g.subject : (emailOf.get(g.subject) ?? '');
		return {
			lastSignIn: signIns.get(norm(email)) ?? null,
			id: g.id,
			role: g.role,
			name: roster ?? g.name ?? null,
			email: g.kind === 'email' && !roster ? g.subject : null,
			offRota: !roster,
			grantedBy: g.grantedBy,
			grantedAt: g.grantedAt,
			revokedBy: g.revokedBy,
			revokedAt: g.revokedAt
		};
	});

	// Coordinators Setup C10 names who still cannot sign in: say exactly what to fix.
	const problems: string[] = [];
	for (const c of coordinators) {
		const p = people.find((x) => norm(x.rota) === c);
		const shown = c.charAt(0).toUpperCase() + c.slice(1);
		if (!p) {
			problems.push(
				`${shown} is named as a leader in Setup, but nobody on the Roster tab is called that. Check the spelling in Setup C10 matches the name in Roster column A.`
			);
		} else if (!p.email.trim()) {
			problems.push(
				`${p.rota} is a leader but has no email on the Roster tab, so cannot sign in. Add their email to their Roster row.`
			);
		}
	}
	return { people: listed, grants: out, problems, youthOn };
}

export type AddOutcome =
	{ ok: true; message: string } | { ok: false; status: 400 | 409; message: string };

export const ROLE_SAID = {
	editor: 'an editor',
	viewer: 'church staff',
	pastor: 'a pastor',
	worship: 'on the Worship team',
	worshipLead: 'the worship leader',
	creativeLead: 'the Creative leader',
	youthCreator: 'a youth creator',
	youthApprover: 'a youth approver'
} as const;
export const YOUTH_OFF_WORDS =
	'The youth account is switched off. Turn it on in Hub settings first, after church leadership has approved it.';
const TRY_AGAIN: AddOutcome = { ok: false, status: 400, message: 'That did not work. Try again.' };

/**
 * "Add someone who is not on the rota": a name, an email and a role. An address already on
 * the Roster gives the role to that Roster row instead; a name the Roster already uses is
 * refused, so two people never look the same on the screen.
 */
export async function addPerson(
	db: D1Database,
	input: { name: unknown; email: unknown; role: unknown },
	by: string
): Promise<AddOutcome> {
	const name = String(input.name ?? '')
		.trim()
		.replace(/\s+/g, ' ');
	const email = cleanEmail(input.email);
	const role = input.role;
	if (!isGrantRole(role)) return { ok: false, status: 400, message: 'Choose a role.' };
	if (!name || name.length > 80) {
		return { ok: false, status: 400, message: 'Type their name, as people know them.' };
	}
	if (!email) {
		return { ok: false, status: 400, message: 'That email address does not look right.' };
	}
	const exists = (who: string): AddOutcome => ({
		ok: false,
		status: 409,
		message: `${who} already has that role.`
	});
	const people = await listPeople(db);
	const onRoster = people.find((p) => norm(p.email) === email);
	if (onRoster) {
		const r = await grantRole(db, { subject: onRoster.rota, kind: 'rota', role }, by);
		if (!r.ok) {
			if (r.reason === 'youth-off') return { ok: false, status: 400, message: YOUTH_OFF_WORDS };
			return r.reason === 'exists' ? exists(onRoster.rota) : TRY_AGAIN;
		}
		return {
			ok: true,
			message: `That address is ${onRoster.rota}'s on the Roster, so ${onRoster.rota} is now ${ROLE_SAID[role]}.`
		};
	}
	if (people.some((p) => norm(p.rota) === name.toLowerCase())) {
		return {
			ok: false,
			status: 400,
			message: `Someone on the Roster is called ${name}. Add a surname so the two are easy to tell apart.`
		};
	}
	const r = await grantRole(db, { subject: email, kind: 'email', role, name }, by);
	if (!r.ok) {
		if (r.reason === 'youth-off') return { ok: false, status: 400, message: YOUTH_OFF_WORDS };
		return r.reason === 'exists' ? exists(name) : TRY_AGAIN;
	}
	return {
		ok: true,
		message: `${name} is now ${ROLE_SAID[role]} and can sign in with that email address.`
	};
}
