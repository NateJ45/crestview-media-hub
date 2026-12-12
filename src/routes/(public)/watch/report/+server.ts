// "Stream not working?" (server/stream-problem.ts). The bot check comes first and fails
// closed: nothing is read or written until it passes.
import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { hashSender } from '#lib/server/enquiries.js';
import { reportStreamProblem, type StreamReport } from '#lib/server/stream-problem.js';
import { TOKEN_FIELD, verifyTurnstile } from '#lib/server/turnstile.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const SAID: Record<StreamReport, [number, string]> = {
	sent: [200, 'Thank you. The team in the booth can see it.'],
	invalid: [400, 'Pick one of the three.'],
	closed: [409, 'No service is on just now, so nothing was sent.'],
	limited: [429, 'The team already has several of these, so this one was not sent.']
};

export const POST: RequestHandler = async ({ request, url, getClientAddress }) => {
	const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
	let ip = 'unknown';
	try {
		ip = getClientAddress();
	} catch {
		// No address (a local preview): everyone shares one bucket.
	}
	const check = await verifyTurnstile(env, {
		token: body[TOKEN_FIELD],
		ip,
		action: 'stream',
		url
	});
	if (check === 'refused' || check === 'unreachable') {
		return json(
			{ ok: false, message: 'That did not go through, so nothing was sent. Please try again.' },
			{ status: check === 'refused' ? 400 : 503 }
		);
	}
	const sender = await hashSender(ip, env.BETTER_AUTH_SECRET ?? 'local');
	const result = await reportStreamProblem(env.DB, { choice: body.choice, sender });
	const [status, message] = SAID[result];
	return json({ ok: result === 'sent', message }, { status });
};
