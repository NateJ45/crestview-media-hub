// Subsplash's signed webhook (docs/REFERENCE.md "Subsplash feed"): verified first, then the hub reads
// Subsplash again. Off is a 404; nothing is written before the signature checks out.
import { env, waitUntil } from 'cloudflare:workers';
import { handleSubsplashWebhook } from '#lib/server/subsplash-webhook.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ request }) =>
	handleSubsplashWebhook(env.DB, env, request, waitUntil);
