// The admin area: coordinators (Setup C10), admins (ADMIN_EMAILS) and granted editors and
// viewers (role_grants). Each page load and action checks its own capability too.
// Form actions are guarded again in #lib/server/admin-route.ts (layout loads do not cover them).
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { getMeta, lastChecked } from '#lib/server/db.js';
import { loadRail, railSundayFor } from '#lib/server/rail.js';
import { loadTourState } from '#lib/server/tours.js';
import { loadFaces } from '#lib/server/profiles.js';
import { can } from '#lib/capabilities.js';
import { formsInApp } from '#lib/server/forms.js';
import { personKey } from '#lib/server/person-key.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { getNavLead } from '#lib/server/nav-lead.js';
import { viewTeamsOf } from '#lib/capabilities.js';
import { loadFrameNav } from '#lib/server/frame-nav.js';
import { streamedLater } from '#lib/server/stream.js';
import type { RailData } from '#lib/top-rail.js';
import { hasHomeSpace } from '#lib/lead-nav.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

export const load: LayoutServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	depends('rota:data');
	depends('hub:notices');
	depends('live:data'); // the rail's clock follows a live run
	const who = requireCan(locals, 'admin.enter', url);
	// The frame load (docs/PERFORMANCE.md "The frame load, 2026-12-10"): what draws the frame is
	// awaited, read together; the rail (with the Needs you count) and faces stream, started once
	// the response is built, so /admin's own queue is read first and the rail reuses it.
	const viewer = { rota: who.rota, key: personKey(locals), roles: locals.roles };
	// The chip's Sunday is awaited below (it decides whether the chip is drawn); the rest streams.
	const railSunday = railSundayFor(env.DB, viewer);
	const rail = streamedLater<RailData>(
		() => loadRail(locals, env.DB, viewer, { formsInApp: formsInApp(env), sunday: railSunday }),
		{ hasSundays: false, sunday: null, forYou: 0, needs: null, live: null }
	);
	// Chosen avatars, for the shared Avatar. Only for people who have the team directory.
	const faces = can(locals.roles, 'team.directory')
		? streamedLater(() => loadFaces(env.DB), {} as Awaited<ReturnType<typeof loadFaces>>)
		: ({} as Awaited<ReturnType<typeof loadFaces>>);
	const [meta, sunday, checkedAt, tours, settings, navLead, frameNav] = await Promise.all([
		getMeta(env.DB),
		railSunday,
		// Checked and changed are two different times (#lib/sync-words.js).
		lastChecked(env.DB),
		loadTourState(env.DB, personKey(locals), locals.user?.id),
		// Which hub switches decide whether a leader page exists, so its tab is not drawn while off.
		getHubSettings(env.DB).catch(() => null),
		// The Leaders desk last switched to (nav-lead.ts), only for someone who leads two teams.
		viewTeamsOf(locals.roles).length > 1 ? getNavLead(env.DB, personKey(locals)) : null,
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
		/** The rail's next-Sunday chip, drawn with the frame (the rest of `rail` streams). */
		railSunday: sunday,
		// Streamed: the phone bar's Today count, the same queue as the page (admin-queue.ts, via the rail).
		navCounts: rail.then((r) => ({ today: r.needs ?? 0 })),
		tours,
		adminFlags: { chat: settings ? !!settings.teamChat : true },
		faces,
		// The frame picks the desk from this and the address (admin-nav.ts currentLeadTeam).
		navLead,
		...(frameNav ?? {}),
		forYou: rail.then((r) => r.forYou)
	};
};
