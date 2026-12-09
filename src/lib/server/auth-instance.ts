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
import { callAction, isFake, scriptRetired } from './sheet.js';

const cache = new Map<string, Auth>();

async function sendLink(email: string, url: string, code?: string, child?: string): Promise<void> {
	// The hub's own sender (docs/REFERENCE.md "Hub mail"): only with MAIL_SIGNIN on AND a sender
	// configured. Anything but a sent answer falls through to the script below, so turning the
	// switch on can never drop a sign-in email. Who may sign in, the limits and the code were all
	// decided before this point (auth.ts); nothing here logs the address or the code.
	if (hubSends(env, 'signin')) {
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
		if (res.ok) return;
		// The script is retired: there is no second sender. The person asks for a new code.
		if (scriptRetired(env)) {
			console.error(`[sign-in] hub mail not sent (${res.reason})`);
			return;
		}
		console.warn(`[sign-in] hub mail not sent (${res.reason}), the script sends it`);
	}
	if (scriptRetired(env)) {
		console.error('[sign-in] no hub sender configured, so no sign-in email was sent');
		return;
	}
	if (isFake(env)) {
		// No Sheet connected, so nothing can send mail. Show the link to the developer only
		// (never the code: codes are not logged anywhere).
		if (dev) console.log(`[sign-in] link for ${child ? 'a guardian' : email}: ${url}`);
		else console.warn('[sign-in] no SHEET_URL set, so no sign-in email was sent');
		return;
	}
	// One email with both. A script from before contract v1.4 ignores `code` and sends the link.
	// `child` (contract 1.13) is set only when `email` is a guardian's inbox for a linked child.
	const res = await callAction(env, {
		action: 'sendSignIn',
		by: 'app',
		email,
		url,
		code,
		...(child ? { child } : {})
	});
	if (!res.ok && res.reason === 'not_found') {
		// Contract 1.10 scripts send to any address the hub admitted, so this is unexpected: an
		// older script still checks the Roster. No address in the log.
		console.warn('[sign-in] sendSignIn answered not_found for an admitted address (old script?)');
	} else if (!res.ok) {
		console.error(`[sign-in] sendSignIn failed: ${res.reason} ${res.message ?? ''}`);
	}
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
