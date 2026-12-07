// The Creative desk's Schedule (docs/CREATIVE-SPLIT-PLAN.md step 2, docs/REFERENCE.md "Creative
// leaders' desk"): the Photo and Video grid (Schedule L:M, still the Sheet's), with the same
// guarded setSlot and `expected` as the AV Schedule and the same warnings (slot-warnings.ts), plus
// the shoots and Creative events on one list. A lead of Creative or an admin only; anyone else, an
// AV-only leader included, gets a plain 404. Every action checks, on the server, that the cell is a
// Photo or Video one (admin-route.ts, gap-actions.ts).
import { env } from 'cloudflare:workers';
import { ADMIN_WEEKS, scheduleData } from '#lib/server/admin-data.js';
import { gapActions } from '#lib/server/gap-actions.js';
import { editActions } from '#lib/server/admin-route.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { requestPull } from '#lib/server/sync.js';
import { requireLead } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { cascadeOn } from '#lib/server/hub-settings.js';
import { listShoots } from '#lib/server/shoots.js';
import { listEvents } from '#lib/server/events.js';
import { creativeCalendar } from '#lib/creative-calendar.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireLead(locals, 'creative', url, 'rota.read');
	depends('rota:data');
	const today = todayIso();
	const until = addDays(today, ADMIN_WEEKS * 7 - 1);
	const [schedule, inTurn, shoots, events] = await Promise.all([
		scheduleData(env.DB, today, ADMIN_WEEKS, new Date(), 'creative'),
		cascadeOn(env.DB),
		listShoots(env.DB).catch(() => []),
		listEvents(env.DB, { teams: ['creative'], from: today }).catch(() => [])
	]);
	return {
		...schedule,
		// Under-18 supervision prompts stay on the AV desk until the Creative rota moves (step 5).
		supervision: [],
		inTurn,
		canEdit: can(locals.roles, 'rota.edit', 'creative'),
		calendar: creativeCalendar(schedule.services, shoots, events, today, until)
	};
};

const deps = (rota: string) => ({
	env,
	db: env.DB,
	// Queue a pull in the realtime room; the page shows the saved value until the copy catches up.
	refresh: () => requestPull(env, true, rota)
});

export const actions = {
	// Photo and Video only: any other cell is refused on the server (OTHER_DESK).
	...editActions(['slot'], deps, 'creative'),
	...gapActions(deps, 'creative')
};
