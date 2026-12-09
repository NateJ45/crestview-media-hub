// The live Better Auth instance for this Worker: one per request origin (the public address,
// a preview URL or localhost), because passkeys and sign-in links are bound to the host name.
// The request's own origin stays trusted as it always was; PUBLIC_ORIGIN and EXTRA_ORIGINS
// (src/lib/server/origin.ts) are trusted as well, so the old and new address both sign in.
import { env, waitUntil } from 'cloudflare:workers';
import { dev } from '$app/env';
import { getRequestEvent } from '$app/server';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { CODE_SECONDS, LINK_SECONDS, buildAuth, type Auth } from './auth.js';
import { rosterFirstName, signInMail } from './hub-mail.js';
import { hubSends, sendMail } from './mail.js';
import { allowedOrigins } from './origin.js';

const cache = new Map<string, Auth>();

async function sendLink(email: string, url: string, code?: string, child?: string): Promise<void> {
	// The hub's own sender (docs/REFERENCE.md "Hub mail") is the only one. Who may sign in, the
	// limits and the code were all decided before this point (auth.ts); nothing here logs the
	// address or the code. Not sent: the person asks for a new code.
	if (!hubSends(env)) {
		// No sender (dev, CI): show the link to the developer only, never the code.
		if (dev) console.log(`[sign-in] link for ${child ? 'a guardian' : email}: ${url}`);
		else console.error('[sign-in] no hub sender configured, so no sign-in email was sent');
		return;
	}
	const res = await sendMail(
		env,
		signInMail({
			to: email,
			url,
			code,
			child,
			name: child ? undefined : await rosterFirstName(env.DB, email),
			linkSeconds: LINK_SECONDS,
			codeSeconds: CODE_SECONDS
		})
	);
	if (!res.ok) console.error(`[sign-in] hub mail not sent (${res.reason})`);
}

export function getAuth(origin: string): Auth {
	let auth = cache.get(origin);
	if (!auth) {
		if (!env.BETTER_AUTH_SECRET && !dev) throw new Error('BETTER_AUTH_SECRET is not set');
		auth = buildAuth({
			database: env.DB,
			rotaDb: env.DB,
			secret: env.BETTER_AUTH_SECRET || 'dev-only-secret-not-for-production-use-000',
			origin,
			otherOrigins: allowedOrigins(env),
			send: sendLink,
			background: waitUntil,
			adminEmails: env.ADMIN_EMAILS,
			cookiePlugin: sveltekitCookies(getRequestEvent)
		});
		cache.set(origin, auth);
	}
	return auth;
}
