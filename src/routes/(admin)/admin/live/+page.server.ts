// Live runs (Insights): every service that was called, and for the one picked its timeline,
// faults and show report. Coordinators (`live.call`).
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { listRuns } from '#lib/server/live.js';
import { summarise } from '#lib/server/live-summary.js';
import { firstName } from '#lib/server/worship-view.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'live.call', url);
	depends('live:data');
	const runs = await listRuns(env.DB);
	const picked = runs.find((r) => r.id === url.searchParams.get('run')) ?? runs[0];
	return {
		// A run named in the address: a phone then opens that run, not the list.
		opened: runs.some((r) => r.id === url.searchParams.get('run')),
		runs: runs.map((r) => ({
			id: r.id,
			date: r.date,
			service: r.service,
			name: r.name,
			state: r.state,
			reported: !!r.report
		})),
		summary: picked ? await summarise(env.DB, picked) : null,
		people: picked
			? {
					started: firstName(picked.startedBy),
					ended: firstName(picked.endedBy ?? ''),
					takeovers: picked.takeovers.map((t) => firstName(t.to))
				}
			: null
	};
};
