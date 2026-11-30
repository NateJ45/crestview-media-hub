// The two small things every /live POST shares: JSON only, and the push to open screens.
import { env, waitUntil } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { notifyLive } from './sync.js';

/** A JSON body or 415/400. A cross-site page cannot send this type without being allowed to. */
export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
	if (!request.headers.get('content-type')?.startsWith('application/json'))
		error(415, 'Send JSON.');
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body || typeof body !== 'object') error(400, 'Bad request.');
	return body;
}

/** Tell every open screen, after the response has gone. */
export function pushLive(rev = 0): void {
	waitUntil(notifyLive(env, rev));
}
