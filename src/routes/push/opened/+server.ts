// The service worker says a notification was tapped: counted for the coordinators' Reach card.
// Only your own send can be marked.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { pushCall } from '#lib/server/push-request.js';
import { markOpened } from '#lib/server/push.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const { person, body } = await pushCall(locals, request, url);
	await markOpened(env.DB, person, String(body.id ?? ''));
	return json({ ok: true });
};
