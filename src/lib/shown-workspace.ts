// The workspace the frame is showing right now, worked out once for the sidebar's switcher and the
// phone's top rail (DESIGN.md "Team workspaces", "Top rail"), so the two never disagree. Leaders
// lead from inside a team: a leader page that runs one team shows that team (leadTeamFor); a page
// more than one workspace reaches keeps the one the person is in (frameSpace with `prefer`).
import type { AnyRole } from '#lib/capabilities.js';
import { frameSpace, leadTeamFor } from '#lib/lead-nav.js';
import { currentTeam, workspaceTeams, type WorkspaceTeam } from '#lib/team-focus.js';
import type { HomeSpace } from '#lib/lead-nav.js';

export interface ShownWorkspace {
	/** The frame: a team's places, the Worship workspace, or the hub frame (Hub settings). */
	workspace: 'team' | 'worship' | 'admin';
	/** In the team frame, which team workspace (AV Team or Creative); undefined with none. */
	team?: WorkspaceTeam;
}

export function shownWorkspace(
	roles: readonly AnyRole[] | null | undefined,
	path: string,
	prefer: HomeSpace | null | undefined,
	navTeam: string | null | undefined
): ShownWorkspace {
	const space = frameSpace(roles ?? [], path, prefer);
	const workspace = space === 'hub' ? 'admin' : space;
	const teams = workspaceTeams(roles ?? undefined);
	if (workspace === 'team' && path.startsWith('/admin')) {
		const t = leadTeamFor(roles ?? [], path, navTeam);
		if (t && teams.includes(t)) return { workspace, team: t };
	}
	return { workspace, team: currentTeam(path, teams, navTeam) };
}

/** The name of the workspace on screen, for the phone's top rail: null for someone with one. */
export function railTeam(
	roles: readonly AnyRole[] | null | undefined,
	path: string,
	prefer: HomeSpace | null | undefined,
	navTeam: string | null | undefined
): WorkspaceTeam | null {
	const teams = workspaceTeams(roles ?? undefined);
	if (teams.length < 2) return null;
	const s = shownWorkspace(roles, path, prefer, navTeam);
	if (s.workspace === 'worship') return 'worship';
	if (s.workspace === 'admin') return null;
	return s.team ?? null;
}
