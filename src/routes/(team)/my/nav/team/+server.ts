// Switch team workspace (src/lib/server/nav-team.ts): AV Team or Creative. A form POST from the
// sidebar's switcher or the phone More sheet, never a GET. The person is always the viewer's key,
// never a field of the request, and the team must be one they can enter. Then on to that team's
// landing page, or, from a Lead page (`lead`), that team's own Lead page when they lead it. The
// leader desk (nav-lead.ts, the rail's Needs you count) follows the same choice (lead-nav.ts).
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guards.js';
import { setNavTeam } from '#lib/server/nav-team.js';
import { setNavLead } from '#lib/server/nav-lead.js';
import { personKey } from '#lib/server/person-key.js';
import { workspaceLanding, workspaceTeams } from '#lib/team-focus.js';
import { leadDeskLanding } from '#lib/admin-nav.js';
import { leadTeamsOf } from '#lib/capabilities.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireRole(locals, 'volunteer', url);
	const person = personKey(locals);
	const form = await request.formData().catch(() => null);
	const team = workspaceTeams(locals.roles).find((t) => t === form?.get('team'));
	if (!person || !team) error(400, 'Nothing to switch to.');
	const leads = leadTeamsOf(locals.roles).includes(team);
	await Promise.all([
		setNavTeam(env.DB, person, team),
		leads ? setNavLead(env.DB, { roles: locals.roles, person }, team).catch(() => false) : false
	]);
	redirect(
		303,
		leads && form?.get('lead') === '1'
			? leadDeskLanding(team)
			: workspaceLanding(team, locals.roles)
	);
};
