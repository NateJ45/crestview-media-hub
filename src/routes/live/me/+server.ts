// What each person says for themselves, behind `team.enter`: "I'm here" and "Station ready"
// before the service, and "I have a problem" during it. D1 only: nothing to the Sheet, no
// email. The person is always `locals.rota`, and only for a service they are on today.
import { jobName, serviceIds } from '#lib/catalog.js';
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { stationTap } from '#lib/server/arrivals.js';
import { clearFlag, currentRun, raiseFlag } from '#lib/server/live.js';
import { plannedService } from '#lib/server/live-plan.js';
import { jsonBody, pushLive } from '#lib/server/live-route.js';
import { jobsOnService, liveState } from '#lib/server/live-view.js';
import { sundayShelved } from '#lib/sunday-shelf.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const { rota } = requireCan(locals, 'team.enter', url);
	const body = await jsonBody(request);
	const viewer = { rota, roles: locals.roles };
	const reply = async (ok: boolean, message = '') =>
		json({ ok, message, state: await liveState(env.DB, viewer) });

	switch (body.action) {
		case 'here':
		case 'ready':
		case 'not-ready': {
			const service = serviceIds().find((s) => s === body.service) ?? 'Traditional';
			const plan = await plannedService(env.DB, rota, service);
			if (!plan?.members.some((m) => m.you))
				return reply(false, 'You are not on that service today.');
			// One "I'm here": with ARRIVALS on, the station tap also records today's arrival.
			await stationTap(env.DB, rota, plan.date, service, body.action, new Date(), arrivalsOn(env));
			pushLive();
			return reply(true);
		}
		case 'flag': {
			if (sundayShelved('problem-report')) return reply(false, 'That is switched off.');
			const run = await currentRun(env.DB);
			if (!run || run.state !== 'live') return reply(false, 'The service is not being called.');
			const jobs = await jobsOnService(env.DB, viewer, run.serviceId, run.service);
			// Only someone with a job on this service, or a leader calling it.
			if (!jobs.length && !can(locals.roles, 'live.call'))
				return reply(false, 'You are not on this service.');
			const r = await raiseFlag(env.DB, rota, jobs.map((j) => jobName(j.role)).join(' and '));
			if (r.ok) pushLive();
			return reply(r.ok);
		}
		case 'unflag': {
			const flag = typeof body.flagId === 'string' ? body.flagId.slice(0, 80) : '';
			const ok = await clearFlag(env.DB, rota, flag, true);
			if (ok) pushLive();
			return reply(ok);
		}
		default:
			return reply(false, 'Unknown action.');
	}
};
