// Remember the team a person last chose on Tools and settings (src/lib/server/nav-team.ts): AV Team,
// Creative, the band, or a team added in the hub that they are on. Since calmer hub step 6 the Tools page's tabs are the only team switch, and
// they send a JSON POST here ({ team }), answered with { ok: true } and no redirect; pages that
// differ by team (`workspaceFor`) read the stored choice. The older form POST (a redirect to that
// team's landing page) still works for any bookmark or old page. Never a GET. The person is always the viewer's key,
// never a field of the request, and the team must be one they can enter. Then on to that team's
// landing page, or, from a Lead page (`lead`), that team's own Lead page when they lead it. The
// leader desk (nav-lead.ts, the rail's Needs you count) follows the same choice (lead-nav.ts).
import { env } from 'cloudflare:workers';
import { error, json, redirect } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guards.js';
import { setNavTeam } from '#lib/server/nav-team.js';
import { teamFocusOnFor } from '#lib/server/hub-settings.js';
import { setNavLead } from '#lib/server/nav-lead.js';
import { personKey } from '#lib/server/person-key.js';
import { isWorkspaceTeam, workspaceLanding, workspaceTeams } from '#lib/team-focus.js';
import { dataTeamsOf, teamTabs } from '#lib/tools-page.js';
import { leadDeskLanding } from '#lib/admin-nav.js';
import { leadTeamsOf } from '#lib/capabilities.js';
import { hasWorshipChoice, worshipLeadGroups } from '#lib/lead-nav.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	// Someone off the rota has tabs only through a team added in the hub (`teamTabs`).
	const added = dataTeamsOf(locals.roles);
	if (!added.length) requireRole(locals, 'volunteer', url);
	const person = personKey(locals);
	const asJson = (request.headers.get('content-type') ?? '').includes('application/json');
	const body = (asJson ? await request.json().catch(() => null) : null) as {
		team?: unknown;
	} | null;
	const form = asJson ? null : await request.formData().catch(() => null);
	// Worship is stored too for someone with Sundays and a worship role (2026-12-10), so a page
	// both workspaces reach keeps the Worship frame after a switch (lead-nav.ts preferredSpace).
	const choices = [
		...workspaceTeams(locals.roles),
		...(hasWorshipChoice(locals.roles) ? (['worship'] as const) : []),
		// With a hub-added team, every tab of their Team page can be the remembered one.
		...(added.length ? teamTabs(locals.roles) : [])
	];
	const team = choices.find((t) => t === (asJson ? body?.team : form?.get('team')));
	if (!person || !team) error(400, 'Nothing to switch to.');
	// The worship band has no Leaders desk (its lead works inside /worship-team), nor has a team
	// added in the hub, so only AV and Creative can carry a switch to a desk.
	const desk = team === 'av' || team === 'creative' ? team : null;
	const leads = desk !== null && leadTeamsOf(locals.roles).includes(desk);
	await Promise.all([
		setNavTeam(env.DB, person, team, locals.roles),
		desk !== null && leads
			? setNavLead(env.DB, { roles: locals.roles, person }, desk).catch(() => false)
			: false
	]);
	if (asJson) return json({ ok: true });
	// No workspace of its own, so no landing page: its tab.
	if (!isWorkspaceTeam(team)) redirect(303, `/my/tools?team=${encodeURIComponent(team)}`);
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
