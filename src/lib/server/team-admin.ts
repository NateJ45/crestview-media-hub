// The writes behind the Roles screen's Teams section and a team lead's "Your team". ONE
// place decides who may change which row (`mayManageTeamMember` in teams.ts, plus the
// capability), so the two pages cannot disagree and every action re-checks on the server:
// - an admin: any team and level except an AV lead (which does not exist);
// - a team lead (creative, youth, worship): members of their OWN team only, never a lead,
//   never another team, never a grant. Youth members: the youth lead or an admin.
// Everything is audited (team-members.ts), removing archives the row, nothing is deleted,
// and nothing is emailed or written to the Sheet. Youth is refused while the setting is off.
import { can, type AnyRole } from '#lib/capabilities.js';
import {
	LEVEL_LABELS,
	TEAM_LABELS,
	isTeamId,
	isTeamLevel,
	isValidMembership,
	leadTeamsOf,
	mayManageTeamMember,
	type TeamId,
	type TeamLevel
} from '#lib/teams.js';
import { cleanEmail, isEligible } from './access.js';
import { listPeople } from './db.js';
import { youthAccountOn } from './hub-settings.js';
import { shortLabel } from './teams-screen.js';
import {
	addTeamMember,
	archiveTeamMember,
	changeTeamLevel,
	getTeamMember
} from './team-members.js';

export interface Actor {
	/** The Roster name of whoever is acting (locals.rota): recorded as granted_by. */
	rota: string;
	roles: readonly AnyRole[];
	/** A team lead: messages name people by first name and last initial, never the full Roster name. */
	short?: boolean;
}

export type TeamResult =
	{ ok: true; message: string } | { ok: false; status: 400 | 403 | 404 | 409; message: string };

const norm = (s: string) => s.trim().toLowerCase();
const REFUSED: TeamResult = {
	ok: false,
	status: 403,
	message: 'You can only change the members of a team you lead.'
};
const TRY_AGAIN: TeamResult = { ok: false, status: 400, message: 'That did not work. Try again.' };
export const YOUTH_OFF = 'The youth account is switched off, so its team is hidden for now.';

function mayChange(actor: Actor, team: TeamId, level: TeamLevel): boolean {
	return (
		can(actor.roles, 'teams.lead') &&
		mayManageTeamMember(can(actor.roles, 'roles.manage'), leadTeamsOf(actor.roles), team, level)
	);
}

/**
 * Add someone to a team. `person` is a Roster name, or `name` plus `email` for someone off the
 * Roster (an address that is on the Roster adds that Roster person instead). Roster names are
 * matched against people On rota, never taken as typed. A lead (`short`) hears back only the
 * name they typed and is never told a typed name or address is on the Roster.
 */
export async function addMember(
	db: D1Database,
	actor: Actor,
	input: { person?: unknown; name?: unknown; email?: unknown; team: unknown; level: unknown }
): Promise<TeamResult> {
	const { team, level } = input;
	if (!isTeamId(team)) return { ok: false, status: 400, message: 'Choose a team.' };
	if (team === 'av' && level === 'lead') {
		return { ok: false, status: 400, message: 'AV has no lead level: the leaders lead AV.' };
	}
	if (!isTeamLevel(level) || !isValidMembership(team, level)) {
		return { ok: false, status: 400, message: 'Choose Member or Lead.' };
	}
	// The team's own check first: a lead who names another team or a lead level is refused
	// whatever else they sent.
	if (!mayChange(actor, team, level)) return REFUSED;
	if (team === 'youth' && !(await youthAccountOn(db))) {
		return { ok: false, status: 400, message: YOUTH_OFF };
	}
	const people = await listPeople(db);
	const show = (n: string) => (actor.short ? shortLabel(n) : n);
	const rawPerson = String(input.person ?? '').trim();
	let target: { subject: string; kind: 'rota' | 'email'; name: string | null; shown: string };
	if (rawPerson) {
		const p = people.find((x) => norm(x.rota) === norm(rawPerson) && isEligible(x));
		if (!p) return { ok: false, status: 400, message: 'Choose someone from the list.' };
		target = { subject: p.rota, kind: 'rota', name: null, shown: show(p.rota) };
	} else {
		const name = String(input.name ?? '')
			.trim()
			.replace(/\s+/g, ' ');
		const email = cleanEmail(input.email);
		if (!name || name.length > 80) {
			return { ok: false, status: 400, message: 'Type their name, as people know them.' };
		}
		if (!email) {
			return { ok: false, status: 400, message: 'That email address does not look right.' };
		}
		const onRoster = people.find((p) => norm(p.email) === email);
		if (onRoster) {
			// A lead hears back the name they typed, so the answer is the same whether or not the
			// address is on the Roster.
			const shown = actor.short ? name : show(onRoster.rota);
			target = { subject: onRoster.rota, kind: 'rota', name: null, shown };
		} else if (!actor.short && people.some((p) => norm(p.rota) === norm(name))) {
			// Only for admins: telling a lead would confirm a Roster name they guessed.
			return {
				ok: false,
				status: 400,
				message: `Somebody here is called ${name} already. Add a last name so the two are easy to tell apart.`
			};
		} else {
			target = { subject: email, kind: 'email', name, shown: name };
		}
	}
	const r = await addTeamMember(
		db,
		{ subject: target.subject, kind: target.kind, team, level, name: target.name },
		actor.rota
	);
	if (!r.ok) {
		return r.reason === 'exists'
			? { ok: false, status: 409, message: `${target.shown} is already on that team.` }
			: TRY_AGAIN;
	}
	const on = `${target.shown} is on the ${TEAM_LABELS[team]} team now`;
	return { ok: true, message: level === 'lead' ? `${on}, as a leader.` : `${on}.` };
}

/** Take a stored member off a team (archive: the row stays as history). */
export async function removeMember(db: D1Database, actor: Actor, id: unknown): Promise<TeamResult> {
	const n = Number(id);
	if (!Number.isInteger(n) || n <= 0)
		return { ok: false, status: 400, message: 'No person given.' };
	const row = await getTeamMember(db, n);
	if (!row) {
		return { ok: false, status: 404, message: 'They are already off that team. Reload the page.' };
	}
	if (!mayChange(actor, row.team, row.level)) return REFUSED;
	const ok = await archiveTeamMember(db, n, actor.rota);
	return ok
		? { ok: true, message: 'Taken off the team. It stays in the history.' }
		: { ok: false, status: 404, message: 'They are already off that team. Reload the page.' };
}

/** Move a stored row between member and lead. Admins only in practice: a lead cannot make a lead. */
export async function setLevel(
	db: D1Database,
	actor: Actor,
	id: unknown,
	level: unknown
): Promise<TeamResult> {
	const n = Number(id);
	if (!Number.isInteger(n) || n <= 0)
		return { ok: false, status: 400, message: 'No person given.' };
	if (!isTeamLevel(level)) return { ok: false, status: 400, message: 'Choose Member or Lead.' };
	const row = await getTeamMember(db, n);
	if (!row) {
		return { ok: false, status: 404, message: 'They are already off that team. Reload the page.' };
	}
	if (!isValidMembership(row.team, level)) {
		return { ok: false, status: 400, message: 'AV has no lead level: the leaders lead AV.' };
	}
	// Both the level it has and the level it will have must be this person's to give.
	if (!mayChange(actor, row.team, row.level) || !mayChange(actor, row.team, level)) return REFUSED;
	const r = await changeTeamLevel(db, n, level, actor.rota);
	return r.ok
		? { ok: true, message: `Now ${LEVEL_LABELS[level].toLowerCase()} of ${TEAM_LABELS[row.team]}.` }
		: TRY_AGAIN;
}
