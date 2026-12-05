// The booth bridge's status, called only by the realtime sidecar's BoothRoom (workers/realtime)
// with the shared NOTIFY_SECRET, after it has checked the bridge's own secret and each message.
// Body {messages: [...]}, at most 20, each re-checked by parseBoothMessage. Nothing is written
// before the caller is verified, and only links an admin switched on keep a status (docs/REFERENCE.md
// "Booth bridge").
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { recordBooth } from '#lib/server/booth.js';
import { bearerMatches } from '#lib/server/sync.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ request }) => {
	if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET)))
		return new Response('Unauthorized', { status: 401 });
	if (!request.headers.get('content-type')?.startsWith('application/json'))
		return new Response('Send JSON', { status: 415 });
	const body = (await request.json().catch(() => null)) as { messages?: unknown } | null;
	if (!body || !Array.isArray(body.messages)) return new Response('Bad request', { status: 400 });
	const wrote = await recordBooth(env.DB, body.messages);
	return json({ wrote });
};
