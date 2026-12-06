// Switch whose hub a guardian is looking at (docs/GUARDIANS-PLAN.md, docs/REFERENCE.md "Linked
// children"). A form POST from the account menu, the phone More sheet and Settings, never a GET.
// `child` is a Roster rota name from the guardian's OWN live links (anything else is refused and
// nothing is written) or '' for their own hub. The session row is the only thing that changes.
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { getAuth } from '#lib/server/auth-instance.js';
import { switchActing } from '#lib/server/guardians.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	// Signed in at all (the guardian, or the child being looked at: the session is the same).
	if (!locals.user) redirect(303, `/sign-in?next=${encodeURIComponent('/my')}`);
	const form = await request.formData().catch(() => null);
	const raw = form?.get('child');
	if (typeof raw !== 'string' || raw.length > 80) error(400, 'Nothing to switch to.');
	const session = await getAuth(url.origin).api.getSession({ headers: request.headers });
	if (!session) redirect(303, '/sign-in');
	const ok = await switchActing(env.DB, session.session.id, session.user.email, raw);
	if (!ok) error(404, 'Nothing to switch to.');
	redirect(303, '/my');
};
