// What the two-minute show report needs: the run's summary, with the faults logged during it
// and what has been written so far. `live.call` only.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { runSummary } from '#lib/server/live-summary.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'live.call', url);
	const summary = await runSummary(env.DB, url.searchParams.get('run') ?? '');
	return summary
		? json(summary, { headers: { 'cache-control': 'private, no-store' } })
		: json({ message: 'That run is not there.' }, { status: 404 });
};
