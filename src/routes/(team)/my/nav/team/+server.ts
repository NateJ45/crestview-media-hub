// Switch team workspace (src/lib/server/nav-team.ts): AV Team or Creative. A form POST from the
// sidebar's switcher or the phone More sheet, never a GET. The person is always the viewer's key,
// never a field of the request, and the team must be one they can enter. Then on to that team's
// landing page, or, from a Lead page (`lead`), that team's own Lead page when they lead it. The
// leader desk (nav-lead.ts, the rail's Needs you count) follows the same choice (lead-nav.ts).
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guards.js';
import { setNavTeam } from '#lib/server/nav-team.js';
import { teamFocusOnFor } from '#lib/server/hub-settings.js';
import { setNavLead } from '#lib/server/nav-lead.js';
import { personKey } from '#lib/server/person-key.js';
import { workspaceLanding, workspaceTeams } from '#lib/team-focus.js';
import { leadDeskLanding } from '#lib/admin-nav.js';
import { leadTeamsOf } from '#lib/capabilities.js';
import { hasWorshipChoice, worshipLeadGroups } from '#lib/lead-nav.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireRole(locals, 'volunteer', url);
	const person = personKey(locals);
	const form = await request.formData().catch(() => null);
	// Worship is stored too for someone with Sundays and a worship role (2026-12-10), so a page
	// both workspaces reach keeps the Worship frame after a switch (lead-nav.ts preferredSpace).
	const choices = [
		...workspaceTeams(locals.roles),
		...(hasWorshipChoice(locals.roles) ? (['worship'] as const) : [])
	];
	const team = choices.find((t) => t === form?.get('team'));
	if (!person || !team) error(400, 'Nothing to switch to.');
	// The worship band has no Leaders desk (its lead works inside /worship-team), so only AV and
	// Creative can carry a switch to a desk.
	const desk = team === 'worship' ? null : team;
	const leads = desk !== null && leadTeamsOf(locals.roles).includes(desk);
	await Promise.all([
		setNavTeam(env.DB, person, team),
		desk !== null && leads
			? setNavLead(env.DB, { roles: locals.roles, person }, desk).catch(() => false)
			: false
	]);
	// From a Lead page, Worship lands on its own Lead page when the person leads there.
	const worshipLead = team === 'worship' ? worshipLeadGroups(locals.roles)[0]?.href : undefined;
	redirect(
		303,
		desk !== null && leads && form?.get('lead') === '1'
			? leadDeskLanding(desk)
			: worshipLead && form?.get('lead') === '1'
				? worshipLead
				: workspaceLanding(team, locals.roles, await teamFocusOnFor(env.DB).catch(() => false))
	);
};
