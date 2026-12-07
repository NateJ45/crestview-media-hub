// Which team workspace a person last switched to (nav_team, migration 0162): per person, in D1,
// never in the browser. The person is always personKey(locals). No row means the first workspace
// they can enter (`currentTeam`, src/lib/team-focus.ts). Nothing is deleted: a switch updates the
// row. Never throws on read.
import type { AnyRole } from '#lib/capabilities.js';
import {
	currentTeam,
	isWorkspaceTeam,
	workspaceTeams,
	type WorkspaceTeam
} from '#lib/team-focus.js';

/**
 * The team workspace a page is drawn in, for someone who can switch between two (the same answer
 * the sidebar gives: `currentTeam`). Undefined for everyone else: their pages are not split.
 */
export async function workspaceFor(
	db: D1Database,
	who: { roles: readonly AnyRole[]; person: string },
	pathname: string
): Promise<WorkspaceTeam | undefined> {
	const teams = workspaceTeams(who.roles);
	if (teams.length < 2) return undefined;
	return currentTeam(pathname, teams, await getNavTeam(db, who.person));
}

/**
 * Is this page drawn in the Creative workspace? Creative-only people are always in it; someone with
 * both is in it when their stored choice (or the page's own team) says so.
 */
export async function inCreativeWorkspace(
	db: D1Database,
	who: { roles: readonly AnyRole[]; person: string },
	pathname: string
): Promise<boolean> {
	const teams = workspaceTeams(who.roles);
	if (!teams.includes('creative')) return false;
	const stored = teams.length > 1 ? await getNavTeam(db, who.person) : null;
	return currentTeam(pathname, teams, stored) === 'creative';
}

export async function getNavTeam(db: D1Database, person: string): Promise<WorkspaceTeam | null> {
	if (!person) return null;
	try {
		const r = await db
			.prepare(`SELECT team AS t FROM nav_team WHERE person = ?`)
			.bind(person)
			.first<{ t: string }>();
		return r && isWorkspaceTeam(r.t) ? r.t : null;
	} catch {
		return null;
	}
}

/** Returns false for a team that is not a workspace (nothing is written). */
export async function setNavTeam(
	db: D1Database,
	person: string,
	team: unknown,
	now = new Date()
): Promise<boolean> {
	if (!person || !isWorkspaceTeam(team)) return false;
	await db
		.prepare(
			`INSERT INTO nav_team (person, team, updated_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT(person) DO UPDATE SET team = ?2, updated_at = ?3`
		)
		.bind(person, team, now.toISOString())
		.run();
	return true;
}
