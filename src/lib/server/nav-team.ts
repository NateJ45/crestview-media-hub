// Which team workspace a person last switched to (nav_team, migration 0162): per person, in D1,
// never in the browser. The person is always personKey(locals). No row means the first workspace
// they can enter (`currentTeam`, src/lib/team-focus.ts). Nothing is deleted: a switch updates the
// row. Never throws on read.
// A tab of a team added in the hub is stored too (2026-12-15): `getTeamTab` reads it, for the Team
// page alone. Such a team has no workspace, so `getNavTeam` still answers only the workspaces and a
// page that differs by team falls to the first one, as it does with no choice stored.
import type { AnyRole } from '#lib/capabilities.js';
import { dataTeamsOf } from '#lib/tools-page.js';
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
	const t = await getTeamTab(db, person);
	return isWorkspaceTeam(t) ? t : null;
}

/**
 * The tab a person last chose on the Team page, as stored: a workspace, or a team added in the hub.
 * Only a suggestion: the caller uses it when it is one of the tabs the person has today, so a team
 * they left, or one since retired, is never opened.
 */
export async function getTeamTab(db: D1Database, person: string): Promise<string | null> {
	if (!person) return null;
	try {
		const r = await db
			.prepare(`SELECT team AS t FROM nav_team WHERE person = ?`)
			.bind(person)
			.first<{ t: string }>();
		return r?.t ?? null;
	} catch {
		return null;
	}
}

/**
 * Returns false, and writes nothing, for a team that is neither a workspace nor a hub-added team
 * these roles are on (`dataTeamsOf`).
 */
export async function setNavTeam(
	db: D1Database,
	person: string,
	team: unknown,
	roles: readonly AnyRole[] = [],
	now = new Date()
): Promise<boolean> {
	if (!person || typeof team !== 'string') return false;
	if (!isWorkspaceTeam(team) && !dataTeamsOf(roles).includes(team)) return false;
	await db
		.prepare(
			`INSERT INTO nav_team (person, team, updated_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT(person) DO UPDATE SET team = ?2, updated_at = ?3`
		)
		.bind(person, team, now.toISOString())
		.run();
	return true;
}
