// The AV Schedule. Its loader and actions are shared with the full rota's Edit switch
// (/my/rota?edit=1) through src/lib/server/schedule-desk.ts; the page draws ScheduleDesk.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { scheduleActions, scheduleDesk } from '#lib/server/schedule-desk.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	return scheduleDesk(env.DB, locals.roles, todayIso(), 'av');
};

export const actions = scheduleActions('av');
