// The stage message from the live screen (README "Hub integrations"): the booth bridge's one write.
// `stage.send` (the live run's callers, coordinators and admins) on every request. GET says whether
// the box is offered (its switch and the ProPresenter link both on) and what is up now; POST sends
// or clears. The words go to the stage display only, are audited by id and length, and nothing
// else on the booth is ever changed from here.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { STAGE_TEXT_MAX } from '#lib/booth-protocol.js';
import { requireCan } from '#lib/server/guards.js';
import { clearStage, currentStage, sendStage, stageAvailable } from '#lib/server/stage-message.js';
import type { RequestHandler } from './$types';

const quiet = { 'cache-control': 'private, no-store' };

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'stage.send', url);
	const available = await stageAvailable(env.DB);
	return json(
		{ available, max: STAGE_TEXT_MAX, current: available ? await currentStage(env.DB) : null },
		{ headers: quiet }
	);
};

const WORDS = {
	off: 'The stage message is not switched on.',
	'bad-text': `Type one short line, up to ${STAGE_TEXT_MAX} characters.`,
	'too-fast': 'Give it a moment, then send again.',
	'no-link': 'The booth link is not on.'
} as const;

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const { rota } = requireCan(locals, 'stage.send', url);
	if (!request.headers.get('content-type')?.startsWith('application/json'))
		return json({ message: 'Send JSON.' }, { status: 415 });
	const body = (await request.json().catch(() => null)) as { op?: unknown; text?: unknown } | null;
	if (body?.op !== 'send' && body?.op !== 'clear')
		return json({ message: 'Nothing to do.' }, { status: 400 });
	const r =
		body.op === 'send'
			? await sendStage(env.DB, env, rota, String(body.text ?? ''))
			: await clearStage(env.DB, env, rota);
	if (!r.ok) return json({ message: WORDS[r.reason] }, { status: r.reason === 'off' ? 404 : 400 });
	return json(
		{
			sent: r.sent,
			message: r.sent
				? body.op === 'send'
					? 'Sent to the stage display.'
					: 'Cleared.'
				: 'The booth is not connected, so nothing was sent.',
			current: await currentStage(env.DB)
		},
		{ headers: quiet }
	);
};
