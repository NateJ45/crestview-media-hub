// The admin area: coordinators (Setup C10), admins (ADMIN_EMAILS) and granted editors and
// viewers (role_grants). Each page load and action checks its own capability too.
// Form actions are guarded again in #lib/server/admin-route.ts (layout loads do not cover them).
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { getMeta, lastChecked } from '#lib/server/db.js';
import { loadRail } from '#lib/server/rail.js';
import { loadTourState } from '#lib/server/tours.js';
import { loadFaces } from '#lib/server/profiles.js';
import { can } from '#lib/capabilities.js';
import { formsInApp } from '#lib/server/forms.js';
import { personKey } from '#lib/server/person-key.js';
import { awayHubOn } from '#lib/away-dates.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { getNavLead } from '#lib/server/nav-lead.js';
import { leadTeamsOf } from '#lib/capabilities.js';
import { loadFrameNav } from '#lib/server/frame-nav.js';
import { hasHomeSpace } from '#lib/lead-nav.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

export const load: LayoutServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	depends('rota:data');
	depends('hub:notices');
	depends('live:data'); // the rail's clock follows a live run
	const who = requireCan(locals, 'admin.enter', url);
	// Independent reads, read together (docs/PERFORMANCE.md).
	const [meta, rail, faces, checkedAt, tours, settings, navLead, frameNav] = await Promise.all([
		getMeta(env.DB),
		loadRail(
			locals,
			env.DB,
			{ rota: who.rota, key: personKey(locals), roles: locals.roles },
			{ formsInApp: formsInApp(env) }
		),
		// Chosen avatars, for the shared Avatar. Only for people who have the team directory.
		can(locals.roles, 'team.directory')
			? loadFaces(env.DB).catch(() => ({}))
			: ({} as Awaited<ReturnType<typeof loadFaces>>),
		// Checked and changed are two different times (#lib/sync-words.js).
		lastChecked(env.DB),
		loadTourState(env.DB, personKey(locals)),
		// Which hub switches decide whether a leader page exists, so its tab is not drawn while off.
		getHubSettings(env.DB).catch(() => null),
		// The Leaders desk last switched to (nav-lead.ts), only for someone who leads two teams.
		leadTeamsOf(locals.roles).length > 1 ? getNavLead(env.DB, personKey(locals)) : null,
		// A leader page that runs a team is drawn in the team's own frame with its Lead group
		// (lead-nav.ts), so it needs that frame's navigation too. Nobody else reads it.
		hasHomeSpace(locals.roles) ? loadFrameNav(locals, who.rota) : null
	]);
	return {
		...who,
		version: meta?.version ?? null,
		syncedAt: meta?.syncedAt ?? '',
		checkedAt,
		loadedAt: Date.now(),
		rail,
		// The phone bar's Today count: the same queue as the page (admin-queue.ts, via the rail).
		navCounts: { today: rail.needs ?? 0 },
		tours,
		adminFlags: { chat: settings ? !!settings.teamChat : true, away: awayHubOn(env) },
		faces,
		// The frame picks the desk from this and the address (admin-nav.ts currentLeadTeam).
		navLead,
		...(frameNav ?? {}),
		forYou: rail.forYou
	};
};
