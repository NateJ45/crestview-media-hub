// "I left home": moves the person's `visit` mark forward (src/lib/server/home-marks.ts). A POST
// from the home page when it is put away, never a GET, so a prefetch or a link scanner cannot
// clear what is new. The person is always the viewer's key, never a field of the request.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guards.js';
import { liveNote } from '#lib/server/coordinator-note.js';
import { markVisit, moveMarkForward } from '#lib/server/home-marks.js';
import { personKey } from '#lib/server/person-key.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireRole(locals, 'volunteer', url);
	const person = personKey(locals);
	if (!person) error(400, 'Nothing to record.');
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body) error(400, 'Nothing to record.');
	// The coordinators' note: the person has read this version (it must be the live one).
	if (typeof body.note === 'string') {
		const live = await liveNote(env.DB);
		if (live && live.version === body.note)
			await moveMarkForward(env.DB, person, 'note', live.version);
		return json({ ok: true });
	}
	await markVisit(env.DB, person, body.quiet === true);
	return json({ ok: true });
};
