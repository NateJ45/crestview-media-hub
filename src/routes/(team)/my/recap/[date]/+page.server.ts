// "Your Sunday": the viewer's own part of one recap. Never anyone else's, and nothing about
// the team's faults, confirmations or checklists.
import { jobName } from '#lib/catalog.js';
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { thanksFor } from '#lib/server/thanks.js';
import { myRecap, myRecaps } from '#lib/server/recap.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	const { rota } = requireCan(locals, 'recap.own', url);
	depends('rota:data');
	// All three are the viewer's own and need nothing from each other: one step.
	const [part, recaps, recentThanks] = await Promise.all([
		myRecap(env.DB, rota, params.date),
		myRecaps(env.DB, rota, 6),
		// Your own recent thanks, where thanks are a thing for you (never anyone else's).
		can(locals.roles, 'thanks.receive') && rota ? thanksFor(env.DB, rota, 4) : []
	]);
	if (!part) error(404, 'There is no recap of your own for that day.');
	// Your other recent Sundays: your own part only, newest first, this one left out.
	const earlier = recaps
		.filter((r) => r.row.date !== params.date)
		.slice(0, 4)
		.map((r) => ({ date: r.row.date, jobs: r.part.jobs.map((j) => jobName(j.role)).join(', ') }));
	return { part, earlier, recentThanks };
};
