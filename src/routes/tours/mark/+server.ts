// Records what happened to a tour or tip, or the off switch. Signed in only; the person is
// always the viewer's key, never a field of the request.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { markStep } from '#lib/server/first-run.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { isOutcome, markTour, setToursOff } from '#lib/server/tours.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'tours.use', url);
	const person = personKey(locals);
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body) error(400, 'Nothing to record.');
	if (typeof body.off === 'boolean') {
		await setToursOff(env.DB, person, body.off);
		return json({ ok: true });
	}
	const { item, version, outcome } = body;
	if (typeof item !== 'string' || typeof version !== 'number' || !isOutcome(outcome)) {
		error(400, 'That is not a tour.');
	}
	if (!(await markTour(env.DB, person, item, version, outcome))) error(400, 'That is not a tour.');
	// Finishing the welcome tour ticks "Take the tour" on Get set up.
	if (
		item === 'tour:welcome-team' &&
		outcome === 'finished' &&
		locals.rota &&
		can(locals.roles, 'team.enter')
	) {
		await markStep(env.DB, locals.rota, 'tour');
	}
	return json({ ok: true });
};
