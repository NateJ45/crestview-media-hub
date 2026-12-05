// Switch notifications on (POST) or off (DELETE) for one device of the signed-in person.
// Nothing is stored unless push is switched on for them, and never on a shared computer.
// The endpoint is never logged. docs/REFERENCE.md "Install and push".
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { NOT_ON_WORDS } from '#lib/push-rules.js';
import { getAuth } from '#lib/server/auth-instance.js';
import { pushCall } from '#lib/server/push-request.js';
import { subscribe, unsubscribe } from '#lib/server/push.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const { person, userId, body } = await pushCall(locals, request, url);
	if (locals.shared) error(403, 'This is a shared computer: notifications stay off here.');
	const session = await getAuth(url.origin).api.getSession({ headers: request.headers });
	const r = await subscribe(
		{ db: env.DB, env },
		{
			person,
			userId,
			sessionId: session?.session.id ?? '',
			userAgent: request.headers.get('user-agent')
		},
		body as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
	);
	if (!r.ok)
		return json(
			{
				message:
					r.reason === 'off'
						? NOT_ON_WORDS
						: r.reason === 'limit'
							? 'That is a lot of devices for one day. Try again tomorrow.'
							: 'This browser’s notifications are not supported.'
			},
			{ status: r.reason === 'off' ? 409 : r.reason === 'limit' ? 429 : 400 }
		);
	return json({ id: r.id });
};

export const DELETE: RequestHandler = async ({ request, locals, url }) => {
	const { person, body } = await pushCall(locals, request, url);
	await unsubscribe(env.DB, person, String(body.id ?? ''));
	return json({ ok: true });
};
