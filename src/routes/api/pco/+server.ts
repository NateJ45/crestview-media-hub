// Planning Center webhook deliveries for plan changes (docs/REFERENCE.md "Planning Center"). 404 while
// PCO_WEBHOOK_SECRET is unset; nothing touches D1 before the signature checks out. A verified
// plan change fetches the plans again in the background (planning-center.ts), which does
// nothing while the switch is off or the token is unset.
import { env, waitUntil } from 'cloudflare:workers';
import { handlePcoWebhook } from '#lib/server/planning-center.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ request }) =>
	handlePcoWebhook(env.DB, env, request, waitUntil);
