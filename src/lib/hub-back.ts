// Hub settings' way back to the workspace the person leads from (DESIGN.md "Lead group and Hub
// settings"): "Back to AV Team", "Back to Creative" or "Back to Worship". One answer for the
// sidebar (where the switcher was) and the phone (a back link over the page title, flow audit
// 2026-12-11, package 3), so the two never disagree. Null outside the hub frame, and for someone
// with no workspace of their own (their leaders' frame is all they have).
import { can, type AnyRole } from '#lib/capabilities.js';
import { frameSpace, hasHomeSpace, type HomeSpace } from '#lib/lead-nav.js';
import { shownWorkspace } from '#lib/shown-workspace.js';
import { WORKSPACE_LABELS } from '#lib/team-focus.js';

export function hubBack(
	roles: readonly AnyRole[] | null | undefined,
	path: string,
	prefer: HomeSpace | null | undefined,
	navTeam: string | null | undefined
): { href: string; label: string } | null {
	if (frameSpace(roles ?? [], path, prefer) !== 'hub' || !hasHomeSpace(roles)) return null;
	if (can(roles, 'team.enter') && !(can(roles, 'worship.enter') && prefer === 'worship')) {
		const team = shownWorkspace(roles, path, prefer, navTeam).team;
		return { href: '/my', label: `Back to ${WORKSPACE_LABELS[team ?? 'av']}` };
	}
	return { href: '/worship-team', label: 'Back to Worship' };
}
