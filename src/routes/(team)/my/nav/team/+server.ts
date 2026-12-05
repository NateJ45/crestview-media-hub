// Switch team workspace (src/lib/server/nav-team.ts): AV Team or Creative. A form POST from the
// sidebar's switcher or the phone More sheet, never a GET. The person is always the viewer's key,
// never a field of the request, and the team must be one they can enter. Then on to that team's
// landing page.
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guards.js';
import { setNavTeam } from '#lib/server/nav-team.js';
import { personKey } from '#lib/server/person-key.js';
import { workspaceLanding, workspaceTeams } from '#lib/team-focus.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireRole(locals, 'volunteer', url);
	const person = personKey(locals);
	const form = await request.formData().catch(() => null);
	const team = workspaceTeams(locals.roles).find((t) => t === form?.get('team'));
	if (!person || !team) error(400, 'Nothing to switch to.');
	await setNavTeam(env.DB, person, team);
	redirect(303, workspaceLanding(team, locals.roles));
};
