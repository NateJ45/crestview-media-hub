// The hub was opened from a home screen. Kept per person only to count how many have the app
// (never shown by name), and ticks "Put the hub on your phone" in Get set up.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { markStep } from '#lib/server/first-run.js';
import { pushCall } from '#lib/server/push-request.js';
import { recordInstall } from '#lib/server/push.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const { person, body } = await pushCall(locals, request, url);
	await recordInstall(env.DB, person, String(body.platform ?? ''));
	if (locals.rota && can(locals.roles, 'team.enter'))
		await markStep(env.DB, locals.rota, 'home-screen');
	return json({ ok: true });
};
