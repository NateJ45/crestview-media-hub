// Which Leaders desk a person last switched to (nav_lead, migration 0183): "Leaders, AV" or
// "Leaders, Creative", for someone who leads two teams (an admin leads every team). Per person, in
// D1, never in the browser, the same pattern as nav_team (nav-team.ts). The person is always
// personKey(locals). No row means the first team they lead. Never throws on read.
import { isLeaderTeam, leadTeamsOf, type AnyRole, type LeaderTeam } from '#lib/capabilities.js';

/** The stored desk, or null (no row, a team they no longer lead, or a read that failed). */
export async function getNavLead(db: D1Database, person: string): Promise<LeaderTeam | null> {
	if (!person) return null;
	try {
		const r = await db
			.prepare(`SELECT team AS t FROM nav_lead WHERE person = ?`)
			.bind(person)
			.first<{ t: string }>();
		return r && isLeaderTeam(r.t) ? r.t : null;
	} catch {
		return null;
	}
}

/**
 * The desk the server works for on shared pages (the rail's Needs you count): the stored choice
 * when the person still leads that team, else the first team they lead. Undefined for someone who
 * leads no team (an editor, church staff). Pages that belong to one team pass their own team.
 */
export async function leadDeskFor(
	db: D1Database,
	who: { roles: readonly AnyRole[]; person: string }
): Promise<LeaderTeam | undefined> {
	const teams = leadTeamsOf(who.roles);
	if (teams.length < 2) return teams[0];
	const stored = await getNavLead(db, who.person);
	return teams.find((t) => t === stored) ?? teams[0];
}

/** Stores the choice. False (nothing written) for a team this person does not lead. */
export async function setNavLead(
	db: D1Database,
	who: { roles: readonly AnyRole[]; person: string },
	team: unknown,
	now = new Date()
): Promise<boolean> {
	if (!who.person || !isLeaderTeam(team) || !leadTeamsOf(who.roles).includes(team)) return false;
	await db
		.prepare(
			`INSERT INTO nav_lead (person, team, updated_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT(person) DO UPDATE SET team = ?2, updated_at = ?3`
		)
		.bind(who.person, team, now.toISOString())
		.run();
	return true;
}
