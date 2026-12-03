// Says where the person is in the Academy, for home's "Pick up where you left off" (module 3,
// docs/TEAMS-PLAN.md). Signed in only, POST only (a GET never writes), the person is always the
// viewer's key and never a field of the request. The value is checked in `markResume`: only a
// real, visible, unfinished lesson, final exam, drill or trainer is stored; anything else is
// answered "ok" and ignored so a page never shows an error for this.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { hideResume, markResume } from '#lib/server/home-resume.js';
import { requireAnyCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireAnyCan(
		locals,
		['guides.read', 'academy.guest', 'social.youth.make', 'practice.play'],
		url
	);
	const body = (await request.json().catch(() => null)) as { ref?: unknown; hide?: unknown } | null;
	const who = { person: personKey(locals), roles: locals.roles };
	// "Not now": hides the current resume item only (home_marks, no expiry).
	if (body?.hide === true) return json({ ok: true, saved: await hideResume(env.DB, who) });
	if (!body || typeof body.ref !== 'string' || body.ref.length > 160) {
		error(400, 'Nothing to record.');
	}
	const saved = await markResume(env.DB, who, body.ref);
	return json({ ok: true, saved });
};
