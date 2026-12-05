// The Feedback sheet posts here, from any signed-in page. JSON only (SvelteKit refuses
// cross-site form posts, and a cross-site JSON post needs a preflight this never answers).
// The sender is the signed-in person; nothing is emailed.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { sendFeedback, type FeedbackInput } from '#lib/server/feedback.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import type { RequestHandler } from './$types';

export const prerender = false;

/** What the toast says once it is stored (the sheet shows it on the page you were on). */
const SENT_WORDS = 'Sent. A leader will see it on their board.';

export const POST: RequestHandler = async ({ locals, url, request }) => {
	const who = requireCan(locals, 'feedback.send', url);
	if (!request.headers.get('content-type')?.startsWith('application/json'))
		error(415, 'Send JSON.');
	const body = (await request.json().catch(() => null)) as FeedbackInput | null;
	const r = await sendFeedback(
		env.DB,
		{ person: personKey(locals), name: who.rota },
		// A map suggestion goes through its own page action, which checks the map.
		body && typeof body === 'object' ? { ...body, map: undefined } : {}
	);
	return json(
		{ ok: r.ok, message: r.ok ? SENT_WORDS : r.message },
		{ status: r.ok ? 200 : r.status, headers: { 'cache-control': 'no-store' } }
	);
};
