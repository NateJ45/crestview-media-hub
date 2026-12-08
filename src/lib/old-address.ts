// The old address, from the browser's side (docs/DOMAIN.md "Redirecting the old address").
// The Worker sends GET requests on the old workers.dev host to PUBLIC_ORIGIN, but a public page
// kept in the edge cache is answered before the Worker runs, and that cache does not tell the
// two hosts apart. So a page that loads on a workers.dev host whose canonical address is
// elsewhere moves itself there. Only workers.dev: localhost and dev builds carry the live
// canonical too and must never jump to it.

/** Where this page should be instead, or null when it is where it belongs. */
export function oldAddressMove(location: URL, canonical: string | null | undefined): string | null {
	if (!location.hostname.endsWith('.workers.dev')) return null;
	let target: URL;
	try {
		target = new URL(canonical ?? '');
	} catch {
		return null;
	}
	if (target.protocol !== 'https:' || target.origin === location.origin) return null;
	if (target.hostname.endsWith('.workers.dev')) return null;
	return target.origin + location.pathname + location.search + location.hash;
}
