// The panic cards for the sheet opened during a live run: the same deck as /my/help, with the
// viewer's job on the running service first.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import type { GearJob } from '#lib/gear.js';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { currentRun } from '#lib/server/live.js';
import { jobsOnService } from '#lib/server/live-view.js';
import { loadPanicDeck, viewerJobs } from '#lib/server/panic-cards.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'gear.read', url);
	const run = await currentRun(env.DB);
	const here = run
		? await jobsOnService(env.DB, { rota, roles: locals.roles }, run.serviceId, run.service)
		: [];
	const jobs: GearJob[] = here.length
		? here.map((j) => j.tone as GearJob)
		: await viewerJobs(env.DB, rota, todayIso());
	return json(await loadPanicDeck(env.DB, { jobs }), {
		headers: { 'cache-control': 'private, no-store' }
	});
};
