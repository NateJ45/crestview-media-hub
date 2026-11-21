// Fallback pull, called every 5 minutes by the realtime Worker's cron (workers/realtime)
// with the shared NOTIFY_SECRET. Pulls only if the Sheet's version moved.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { bearerMatches, syncFromSheet } from '#lib/server/sync.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ request }) => {
	if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET))) {
		return new Response('Unauthorized', { status: 401 });
	}
	try {
		return json(await syncFromSheet(env, { who: 'cron' }));
	} catch (e) {
		console.error('cron pull failed', e);
		return json({ error: (e as Error).name, message: (e as Error).message }, { status: 502 });
	}
};
