// The Creative desk's Schedule (docs/CREATIVE-SPLIT-PLAN.md step 2, docs/REFERENCE.md "Creative
// leaders' desk"): the Photo and Video grid (Schedule L:M, still the Sheet's), with the same
// guarded setSlot and `expected` as the AV Schedule and the same warnings (slot-warnings.ts), plus
// the shoots and Creative events on one list. A lead of Creative or an admin only; anyone else, an
// AV-only leader included, gets a plain 404. Every action checks, on the server, that the cell is a
// Photo or Video one (admin-route.ts, gap-actions.ts).
import { env } from 'cloudflare:workers';
import { ADMIN_WEEKS } from '#lib/server/admin-data.js';
import { scheduleActions, scheduleDesk } from '#lib/server/schedule-desk.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { requireLead } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { listShoots } from '#lib/server/shoots.js';
import { listEvents } from '#lib/server/events.js';
import { creativeCalendar } from '#lib/creative-calendar.js';
import { redirect } from '@sveltejs/kit';
import { opensScheduleDesk, scheduleDeskFrom } from '#lib/schedule-link.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireLead(locals, 'creative', url, 'rota.read');
	// Moved to the full rota's Edit switch (docs/LEADER-PAGES-PLAN.md step 2): 308 there for anyone who
	// may open it (opensScheduleDesk, the same test Many weeks makes); the shoots and Creative events of
	// Coming up are on Events. Only someone the rota would turn away still gets this page.
	if (opensScheduleDesk(locals.roles)) redirect(308, scheduleDeskFrom(url.search));
	depends('rota:data');
	const today = todayIso();
	const until = addDays(today, ADMIN_WEEKS * 7 - 1);
	const [schedule, shoots, events] = await Promise.all([
		scheduleDesk(env.DB, locals.roles, today, 'creative', personKey(locals)),
		listShoots(env.DB).catch(() => []),
		listEvents(env.DB, { teams: ['creative'], from: today }).catch(() => [])
	]);
	return {
		...schedule,
		calendar: creativeCalendar(schedule.services, shoots, events, today, until)
	};
};

// Photo and Video only: any other cell is refused on the server (OTHER_DESK).
export const actions = scheduleActions('creative');
