// Switch Leaders desk (src/lib/server/nav-lead.ts): "Leaders, AV" or "Leaders, Creative". A form
// POST from the workspace switcher (sidebar or phone More sheet), never a GET. The person is
// always the viewer's key, never a field of the request, and the team must be one they lead
// (an admin leads every team). Then on to that desk's Today.
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { setNavLead } from '#lib/server/nav-lead.js';
import { personKey } from '#lib/server/person-key.js';
import { isLeaderTeam } from '#lib/capabilities.js';
import { leadDeskLanding } from '#lib/admin-nav.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'admin.enter', url);
	const form = await request.formData().catch(() => null);
	const team = form?.get('team');
	const ok =
		isLeaderTeam(team) &&
		(await setNavLead(env.DB, { roles: locals.roles, person: personKey(locals) }, team));
	if (!ok || !isLeaderTeam(team)) error(400, 'Nothing to switch to.');
	redirect(303, leadDeskLanding(team));
};
