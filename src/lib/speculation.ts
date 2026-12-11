// Public pages loaded before the tap (docs/REFERENCE.md "Security headers", "Speculation rules").
// A signed-out public page carries a `Speculation-Rules` header naming one JSON file; supporting
// browsers (Chrome, Edge) then prerender a public page when a link to it is hovered (desktop)
// or pressed (touch), so the press opens a finished page. No inline script, so the CSP needs no
// 'inline-speculation-rules': the file is fetched from the hub itself ('self').
// Never a signed-in page, never /try, sign in or any page with a form.

/** Where the rules file is served (src/routes/speculation-rules.json/+server.ts). */
export const SPECULATION_PATH = '/speculation-rules.json';

/** The browser's type for a rules file; any other type and the rules are ignored. */
export const SPECULATION_TYPE = 'application/speculationrules+json';

/** The only pages ever prerendered: the landing page and its five content pages. */
export const SPECULATION_PAGES = ['/', '/av', '/creative', '/worship', '/watch', '/learn'] as const;

/** The pages that carry the header: every signed-out public page that can link to the six. */
export const SPECULATION_ROUTES: ReadonlySet<string> = new Set([
	'/(public)',
	'/(public)/av',
	'/(public)/creative',
	'/(public)/worship',
	'/(public)/watch',
	'/(public)/learn',
	'/(public)/try',
	'/(public)/sign-in',
	'/(public)/privacy'
]);

/** The rules file's body: document rules, `moderate` (hover or pointer down). */
export function speculationRules() {
	return {
		prerender: [
			{
				source: 'document',
				where: {
					and: [
						{ href_matches: [...SPECULATION_PAGES] },
						// A link may opt out (`data-no-prerender`), and a link that opens elsewhere is skipped.
						{ not: { selector_matches: '[data-no-prerender], [target="_blank"]' } }
					]
				},
				eagerness: 'moderate'
			}
		]
	};
}

/** The response header's value (a quoted URL, as the header's grammar asks). */
export const SPECULATION_HEADER = `"${SPECULATION_PATH}"`;

/** Should this response name the rules file? A signed-out HTML page of a listed route only. */
export function wantsSpeculation(req: {
	method: string;
	routeId: string | null;
	signedIn: boolean;
	status: number;
	contentType: string | null;
}): boolean {
	return (
		(req.method === 'GET' || req.method === 'HEAD') &&
		req.status === 200 &&
		!req.signedIn &&
		req.routeId !== null &&
		SPECULATION_ROUTES.has(req.routeId) &&
		!!req.contentType &&
		req.contentType.startsWith('text/html')
	);
}

/** The path of a link (no trailing slash), when it is one of the six pages; else null. */
export function speculationTarget(url: URL, origin: string): string | null {
	if (url.origin !== origin) return null;
	const path = url.pathname.replace(/\/+$/, '') || '/';
	return (SPECULATION_PAGES as readonly string[]).includes(path) ? path : null;
}
