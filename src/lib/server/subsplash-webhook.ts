// Subsplash's webhook (docs/REFERENCE.md "Subsplash feed"): a signed "something changed" that makes the hub
// read Subsplash again at once instead of waiting for the pull. It never stores the payload:
// a verified call only runs `refreshSubsplash`, which reads Subsplash itself.
//
// Verify before anything else, and fail closed: off (keys, webhook secret or Hub setting
// missing) is a plain 404; no signing scheme yet (WEBHOOK_SCHEME null, subsplash-api.ts), a
// missing or wrong signature, or a body over the cap is a 401 or 413 that writes nothing.
import { subsplashOn, type SubsplashEnv } from '#lib/subsplash.js';
import { getHubSettings } from './hub-settings.js';
import { bodyText } from './read-capped.js';
import { refreshSubsplash } from './subsplash.js';
import { WEBHOOK_SCHEME, type WebhookScheme } from './subsplash-api.js';

export const WEBHOOK_MAX_BYTES = 64_000;

function fromHex(s: string): Uint8Array<ArrayBuffer> | null {
	if (!/^(?:[0-9a-f]{2})+$/i.test(s)) return null;
	return Uint8Array.from(s.match(/../g)!.map((h) => parseInt(h, 16)));
}

function fromBase64(s: string): Uint8Array<ArrayBuffer> | null {
	if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
	try {
		return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
	} catch {
		return null;
	}
}

/**
 * Does `signature` (the header's value) carry the HMAC-SHA256 of `body` under `secret`, as the
 * scheme says? Constant time (crypto.subtle.verify). False for anything malformed.
 */
export async function signatureMatches(
	scheme: WebhookScheme | null,
	secret: string | undefined,
	body: string,
	signature: string | null
): Promise<boolean> {
	if (!scheme || !secret || !signature) return false;
	let value = signature.trim();
	if (scheme.prefix) {
		if (!value.startsWith(scheme.prefix)) return false;
		value = value.slice(scheme.prefix.length);
	}
	const mac = scheme.encoding === 'hex' ? fromHex(value) : fromBase64(value);
	if (!mac || mac.length !== 32) return false;
	const enc = new TextEncoder();
	const key = await crypto.subtle.importKey(
		'raw',
		enc.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['verify']
	);
	return crypto.subtle.verify('HMAC', key, mac, enc.encode(body));
}

/** The whole receiver, for the route. `defer` is waitUntil. */
export async function handleSubsplashWebhook(
	db: D1Database,
	env: SubsplashEnv,
	request: Request,
	defer: (p: Promise<unknown>) => void,
	scheme: WebhookScheme | null = WEBHOOK_SCHEME
): Promise<Response> {
	// Reads only: is it switched on at all? Off looks like no route.
	if (!env.SUBSPLASH_WEBHOOK_SECRET?.trim() || !subsplashOn(env, await getHubSettings(db)))
		return new Response('Not found', { status: 404 });
	const body = await bodyText(request, WEBHOOK_MAX_BYTES);
	if (body === null) return new Response('Too large', { status: 413 });
	const signature = scheme ? request.headers.get(scheme.header) : null;
	if (!(await signatureMatches(scheme, env.SUBSPLASH_WEBHOOK_SECRET, body, signature))) {
		// Logged, never written: anyone can reach this address.
		console.warn('subsplash webhook refused', scheme ? 'signature' : 'no scheme yet');
		return new Response('Refused', { status: 401 });
	}
	defer(refreshSubsplash(db, env, { force: true }));
	return new Response(null, { status: 204 });
}
