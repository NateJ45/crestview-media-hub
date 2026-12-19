// The AV Schedule moved to the full rota's Edit switch (docs/LEADER-PAGES-PLAN.md step 2, Nathan
// 2026-12-11): the same ScheduleDesk, loader and actions (src/lib/server/schedule-desk.ts). Anyone
// who may open the rota (opensScheduleDesk: the team area, or a Creative leader off the Roster since
// the flow audit's package 1) is sent there with 308 and the query kept; only someone the rota would
// turn away (a pastor who may read it) still gets the desk here.
import { redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { scheduleActions, scheduleDesk } from '#lib/server/schedule-desk.js';
import { opensScheduleDesk, scheduleDeskFrom } from '#lib/schedule-link.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	if (opensScheduleDesk(locals.roles)) redirect(308, scheduleDeskFrom(url.search));
	depends('rota:data');
	return scheduleDesk(env.DB, locals.roles, todayIso(), 'av', personKey(locals));
};

export const actions = scheduleActions('av');
