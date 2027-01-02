// The Worship workspace: the worship team (and coordinators and admins). Not prerendered and
// never cached. `version` lets the frame's live connection notice a rota change it missed.
// Church staff, editors and the AV team without a worship role are sent away by the guard.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { getMeta } from '#lib/server/db.js';
import { loadRail } from '#lib/server/rail.js';
import { formsInApp } from '#lib/server/forms.js';
import { personKey } from '#lib/server/person-key.js';
import { loadTourState } from '#lib/server/tours.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { bandOn } from '#lib/server/band-rota.js';
import { can } from '#lib/capabilities.js';
import { chatUnreadTotal, viewerOf } from '#lib/server/chat.js';
import { whoLeads } from '#lib/server/who-leads.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

export const load: LayoutServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const who = requireCan(locals, 'worship.enter', url);
	depends('rota:data');
	depends('hub:notices');
	depends('live:data'); // the rail's clock follows a live run
	// Independent reads, read together (docs/PERFORMANCE.md).
	const [meta, rail, tours, chatUnread, settings, leaders] = await Promise.all([
		getMeta(env.DB),
		loadRail(
			locals,
			env.DB,
			{ rota: who.rota, key: personKey(locals), roles: locals.roles },
			{ formsInApp: formsInApp(env) }
		),
		loadTourState(env.DB, personKey(locals), locals.user?.id),
		// Team chat: null while the switch is off or chat is not open to them (no Chat item then).
		can(locals.roles, 'chat.read') ? chatUnreadTotal(env.DB, viewerOf(locals)) : null,
		getHubSettings(env.DB),
		whoLeads(env.DB, viewerOf(locals), env.ADMIN_EMAILS)
	]);
	return {
		...who,
		/** Who leads each team, for the "Who can" line (frame-nav.ts has it for the other areas). */
		whoLeads: leaders,
		version: meta?.version ?? null,
		rail,
		tours,
		// The Band item shows only while bandRota is on and the person may read the band.
		bandOn: bandOn(settings) && can(locals.roles, 'band.read'),
		chatOn: chatUnread !== null,
		chatUnread: chatUnread ?? 0
	};
};
