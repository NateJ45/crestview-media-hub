// "Stop these emails" from an email's foot or a mail app's unsubscribe button (docs/REFERENCE.md
// "Hub mail", src/lib/server/mail-optout.ts). The token names the person and the kind. A GET only
// shows the choice (mail scanners open links); the page's own POST stops or starts that one kind.
// No sign-in, no name on the page, nothing else about the person.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { audit } from '#lib/server/db.js';
import { EMAIL_SETTINGS } from '#lib/email-settings.js';
import { isStopped, setStopped, verifyStopToken } from '#lib/server/mail-optout.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params }) => {
	const t = await verifyStopToken(env.LINK_SECRET, params.token);
	if (!t) return { state: 'bad' as const };
	return {
		state: 'ok' as const,
		what: EMAIL_SETTINGS[t.kind].stop,
		stopped: await isStopped(env.DB, t.person, t.kind)
	};
};

async function act(token: string, stop: boolean) {
	const t = await verifyStopToken(env.LINK_SECRET, token);
	if (!t) return fail(403, { message: 'This link does not work. Ask a leader.' });
	await setStopped(env.DB, t.person, t.kind, stop);
	// Who is never in the audit row: the kind only.
	await audit(env.DB, 'app', stop ? 'mail:stop' : 'mail:start', { kind: t.kind });
	return { done: stop ? ('stopped' as const) : ('started' as const) };
}

export const actions: Actions = {
	stop: ({ params }) => act(params.token, true),
	start: ({ params }) => act(params.token, false)
};
