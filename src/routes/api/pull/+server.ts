// The pull itself, called only by the realtime Worker's RotaRoom alarm (workers/realtime)
// with the shared NOTIFY_SECRET: after a Sheet hook, and every 5 minutes from the cron.
// Body {force?, who?}. Writes D1 only if the Sheet's data hash moved, or force.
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
		const body = (await request.json().catch(() => ({}))) as { force?: unknown; who?: unknown };
		const who = typeof body.who === 'string' ? body.who.slice(0, 40) : 'cron';
		return json(await syncFromSheet(env, { force: body.force === true, who }));
	} catch (e) {
		console.error('cron pull failed', e);
		return json({ error: (e as Error).name, message: (e as Error).message }, { status: 502 });
	}
};
