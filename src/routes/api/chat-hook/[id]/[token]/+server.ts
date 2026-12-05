// Incoming webhooks for chat (build C, docs/REFERENCE.md "Team chat", "Incoming webhooks"): a
// service posts `{"text": "..."}` as JSON to the link a leader made once in chat settings. The id,
// the token (against a salted hash), the switch and the hourly limit are all checked BEFORE any D1
// write (`receiveHook`); a missing, revoked or wrong link is the same plain 404. The words become
// one calm Hub line through `postHubLine` (cleaned, links only through `safeHref` when drawn).
// Never a session, never a name, nothing emailed or pushed.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { receiveHook } from '#lib/server/chat-hub.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const noStore = { 'cache-control': 'private, no-store' };

export const POST: RequestHandler = async ({ params, request }) => {
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
		error(415, 'JSON only');
	const body = await request.json().catch(() => null);
	const r = await receiveHook(env.DB, env, params.id, params.token, body);
	if (r === 'missing' || r === 'off') error(404, 'Not found');
	if (r === 'limit')
		return json({ message: 'Too many lines this hour.' }, { status: 429, headers: noStore });
	if (r === 'empty')
		return json({ message: 'Send {"text": "..."}.' }, { status: 400, headers: noStore });
	return json({ ok: true }, { headers: noStore });
};
