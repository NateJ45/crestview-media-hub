// The AV Schedule moved to the full rota's Edit switch (docs/LEADER-PAGES-PLAN.md step 2, Nathan
// 2026-12-11): the same ScheduleDesk, loader and actions (src/lib/server/schedule-desk.ts). Anyone
// who may open the team area is sent there with 308 and the query kept; someone off the Roster
// (no team.enter, who cannot open /my/rota yet: flow audit package 1) still gets the desk here.
import { redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { scheduleActions, scheduleDesk } from '#lib/server/schedule-desk.js';
import { scheduleDeskFrom } from '#lib/schedule-link.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	if (can(locals.roles, 'team.enter')) redirect(308, scheduleDeskFrom(url.search));
	depends('rota:data');
	return scheduleDesk(env.DB, locals.roles, todayIso(), 'av');
};

export const actions = scheduleActions('av');
