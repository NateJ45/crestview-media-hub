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
