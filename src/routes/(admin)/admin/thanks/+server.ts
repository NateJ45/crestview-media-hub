// Coordinator thanks: send (to named Roster people, or to everyone who served a Sunday) and
// archive. The giver is always locals.rota. Private; audited; nothing is emailed.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { archiveThanks, giveThanks, sundayTeam } from '#lib/server/thanks.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url, request }) => {
	const { rota } = requireCan(locals, 'thanks.give', url);
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body) return json({ message: 'Nothing to send.' }, { status: 400 });
	if (typeof body.archive === 'string') {
		const done = await archiveThanks(env.DB, body.archive, rota);
		return json(
			{ message: done ? 'Archived.' : 'It is already archived.' },
			{ status: done ? 200 : 404 }
		);
	}
	const sunday = typeof body.sunday === 'string' ? body.sunday : '';
	const to = body.team
		? await sundayTeam(env.DB, sunday)
		: Array.isArray(body.to)
			? body.to.filter((n): n is string => typeof n === 'string').slice(0, 100)
			: [];
	const r = await giveThanks(env.DB, {
		by: rota,
		to,
		reason: body.reason,
		note: body.note,
		sunday
	});
	return json({ message: r.message }, { status: r.ok ? 200 : r.status });
};
