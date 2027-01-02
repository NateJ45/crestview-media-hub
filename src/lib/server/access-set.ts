// The one write behind the Roles screen's per-person controls: "set <person>'s <field> to
// <value>". It never writes a table itself: it works out which existing writer the change
// needs (the AV leaders list in av-access.ts, a team row in team-admin.ts, a grant in
// role-grants.ts) and calls it, so every rule those keep (audit, archive never delete, youth
// off, AV has no lead row) still holds. The person is a row of accessScreen, which the page
// action builds on the server: a name or address from the form is only a key into that list,
// except an `email:` key for someone no longer on it (Undo after their last place went), which
// needs the name sent beside it, the same as "Add someone not on the rota".
import { TEAM_LABELS, isTeamId, type TeamId } from '#lib/teams.js';
import { cleanEmail } from './access.js';
import { addLeader, removeLeader } from './av-access.js';
import { grantRole, revokeGrant } from './role-grants.js';
import { addMember, removeMember, setLevel, type Actor } from './team-admin.js';
import { ROLE_SAID, YOUTH_OFF_WORDS } from './roles-screen.js';
import {
	emptyTeams,
	isExtraRole,
	type AccessRow,
	type ExtraRole,
	type Place
} from './access-screen.js';

export type SetField = TeamId | ExtraRole | 'grant';
export type SetOutcome =
	{ ok: true; message: string } | { ok: false; status: 400 | 403 | 404 | 409; message: string };

const isPlace = (v: unknown): v is Place => v === 'none' || v === 'member' || v === 'lead';
const PLACE_SAID: Record<Place, string> = {
	none: 'off',
	member: 'a member of',
	lead: 'a leader of'
};
const bad = (message: string, status: 400 | 404 | 409 = 400): SetOutcome => ({
	ok: false,
	status,
	message
});
const first = (name: string) => name.trim().split(/\s+/)[0] || name;

export const isSetField = (v: unknown): v is SetField =>
	isTeamId(v) || isExtraRole(v) || v === 'grant';

/**
 * Find the person the page means. `key` is `rota:<name>` or `email:<address>`; an `email:` key
 * that is not on the list is someone whose last place was just taken away (Undo), and needs
 * `name`.
 */
export function resolveRow(
	rows: readonly AccessRow[],
	key: unknown,
	name: unknown
): AccessRow | null {
	const k = String(key ?? '')
		.trim()
		.toLowerCase();
	const hit = rows.find((r) => r.key === k);
	if (hit) return hit;
	if (!k.startsWith('email:')) return null;
	const email = cleanEmail(k.slice(6));
	const typed = String(name ?? '')
		.trim()
		.replace(/\s+/g, ' ');
	if (!email || !typed || typed.length > 80) return null;
	return {
		key: `email:${email}`,
		name: typed,
		email,
		onRoster: false,
		onRota: false,
		admin: false,
		leaderId: null,
		teams: emptyTeams(),
		extras: {},
		legacy: [],
		lastSignIn: null
	};
}

/** A Roster person who is not On rota cannot be put on a team by name (team-admin.ts). */
const notOnRota = (row: AccessRow, who: string): SetOutcome | null =>
	row.onRoster && !row.onRota
		? bad(
				`${who} is not on the schedule just now, so they cannot join a team here. Open them on People and choose Yes for "On the schedule" first.`
			)
		: null;

/** Who a team write names: a Roster person by name, anyone else by name and address. */
const memberOf = (row: AccessRow) =>
	row.onRoster ? { person: row.name } : { name: row.name, email: row.email };

export async function setAccess(
	db: D1Database,
	actor: Actor,
	row: AccessRow,
	field: SetField,
	value: unknown,
	youthOn: boolean
): Promise<SetOutcome> {
	const who = first(row.name);

	// ---- Editor and Church staff: a grant each ----
	if (isExtraRole(field)) {
		const on = value === 'on';
		if (!on && value !== 'off') return bad('Choose on or off.');
		const held = row.extras[field];
		if (on) {
			if (held) return { ok: true, message: `${who} is already ${ROLE_SAID[field]}.` };
			const r = await grantRole(
				db,
				row.onRoster
					? { subject: row.name, kind: 'rota', role: field }
					: { subject: row.email, kind: 'email', role: field, name: row.name },
				actor.rota
			);
			if (!r.ok && r.reason === 'exists') return { ok: true, message: `${who} already has that.` };
			return r.ok ? { ok: true, message: `${who} is now ${ROLE_SAID[field]}.` } : bad('Try again.');
		}
		if (!held) return { ok: true, message: `${who} is not ${ROLE_SAID[field]}.` };
		return (await revokeGrant(db, held, actor.rota))
			? { ok: true, message: `${who} is no longer ${ROLE_SAID[field]}.` }
			: bad('That was already taken away. Reload the page.', 404);
	}

	// ---- An older grant (worship, Creative leader, youth strings): take away only ----
	if (field === 'grant') {
		const id = Number(value);
		const g = row.legacy.find((x) => x.id === id);
		if (!g) return bad('That is not one of theirs. Reload the page.', 404);
		return (await revokeGrant(db, id, actor.rota))
			? { ok: true, message: `Taken away from ${who}.` }
			: bad('That was already taken away. Reload the page.', 404);
	}

	// ---- A team: none, member or lead ----
	const team = field;
	if (!isPlace(value)) return bad('Choose Not on it, Member or Leader.');
	if (team === 'youth' && !youthOn) return bad(YOUTH_OFF_WORDS);
	const t = row.teams[team];
	const label = TEAM_LABELS[team];
	const done = (): SetOutcome =>
		value === 'none'
			? { ok: true, message: `${who} is off ${label}.` }
			: { ok: true, message: `${who} is now ${PLACE_SAID[value]} ${label}.` };
	if (value === 'none' && t.floor) {
		return bad(
			`${who} is on ${label} because of the schedule (${t.from.join(', ').toLowerCase()}), so they stay a member.`,
			409
		);
	}

	if (team === 'av') {
		if (value === 'lead') {
			if (row.leaderId !== null) return done();
			if (!row.onRoster) return bad('Only someone in People can be an AV leader.');
			const r = await addLeader(db, row.name, actor.rota);
			if (!r.ok && r.reason !== 'exists') return bad('Choose someone in People.');
			return done();
		}
		// Member or none: off the leaders list first.
		if (row.leaderId !== null) {
			const r = await removeLeader(db, row.leaderId, actor.rota);
			if (!r.ok) return bad('They are not on the AV leaders list any more. Reload the page.', 404);
		}
		if (value === 'member' && !t.floor && t.storedId === null) {
			const stop = notOnRota(row, who);
			if (stop) return stop;
			const r = await addMember(db, actor, { ...memberOf(row), team: 'av', level: 'member' });
			if (!r.ok && r.status !== 409) return r;
		}
		if (value === 'none' && t.storedId !== null) {
			const r = await removeMember(db, actor, t.storedId);
			if (!r.ok) return r;
		}
		return done();
	}

	// Creative, Worship, Youth: one stored row, moved between member and lead, or archived.
	if (value === 'none') {
		if (t.storedId === null) return done();
		const r = await removeMember(db, actor, t.storedId);
		return r.ok ? done() : r;
	}
	if (t.storedId !== null) {
		if (t.storedLevel === value) return done();
		const r = await setLevel(db, actor, t.storedId, value);
		return r.ok ? done() : r;
	}
	// No stored row: a derived member needs one only to become a leader.
	if (value === 'member' && t.floor) return done();
	const stop = notOnRota(row, who);
	if (stop) return stop;
	const r = await addMember(db, actor, { ...memberOf(row), team, level: value });
	return r.ok || r.status === 409 ? done() : r;
}
