// The hub's address, from one setting (docs/DOMAIN.md). PUBLIC_ORIGIN is the address people
// use; EXTRA_ORIGINS (comma list) keeps the old address working during a change-over.

export interface OriginEnv {
	PUBLIC_ORIGIN?: string;
	EXTRA_ORIGINS?: string;
}

/** "https://host/path" to "https://host"; null when it is not an http(s) address. */
export function normalizeOrigin(value: string | null | undefined): string | null {
	const text = (value ?? '').trim();
	if (!text) return null;
	try {
		const url = new URL(text);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
		return url.origin;
	} catch {
		return null;
	}
}

/**
 * The address to put in links, canonical tags and the like. Falls back to the request's own
 * origin when PUBLIC_ORIGIN is unset (local dev, a preview URL); '' when neither is known.
 */
export function publicOrigin(env: OriginEnv, requestUrl?: URL | string): string {
	return (
		normalizeOrigin(env.PUBLIC_ORIGIN) ??
		normalizeOrigin(requestUrl === undefined ? null : String(requestUrl)) ??
		''
	);
}

/** Every address the hub answers on: PUBLIC_ORIGIN first, then EXTRA_ORIGINS, no repeats. */
export function allowedOrigins(env: OriginEnv): string[] {
	const list = [env.PUBLIC_ORIGIN ?? '', ...(env.EXTRA_ORIGINS ?? '').split(',')]
		.map((v) => normalizeOrigin(v))
		.filter((v): v is string => v !== null);
	return [...new Set(list)];
}

/**
 * Where a request on an old address (an EXTRA_ORIGINS host, never PUBLIC_ORIGIN) should go: the
 * same path and query on PUBLIC_ORIGIN, for GET and HEAD only. Null when it stays. `/api/` stays
 * on the old host (machine callers: a client drops its Authorization header on a cross-host
 * redirect, and the Sheet's script posts), and so does every other method (docs/DOMAIN.md
 * "Redirecting the old address").
 */
export function oldAddressRedirect(env: OriginEnv, url: URL, method: string): string | null {
	if (method !== 'GET' && method !== 'HEAD') return null;
	const target = normalizeOrigin(env.PUBLIC_ORIGIN);
	if (!target || url.origin === target) return null;
	const old = allowedOrigins(env).slice(1);
	if (!old.includes(url.origin)) return null;
	if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return null;
	return target + url.pathname + url.search;
}
