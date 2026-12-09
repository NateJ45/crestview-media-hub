// Public addresses that are now sections of another page. Their routes answer 308 with the
// query kept (src/routes/(public)/<old>/+server.ts), so old emails, bookmarks and links in
// stored pages still land in the right place. DESIGN.md "Public shell".

export const MOVED = {
	'/jobs': '/#jobs',
	'/sunday': '/#sunday',
	'/get-involved': '/#join',
	'/team': '/sign-in',
	// Flyer words for the public worship page (2026-12-09).
	'/sing': '/worship',
	'/band': '/worship',
	'/choir': '/worship'
} as const;
export type MovedPath = keyof typeof MOVED;

/** The new address, with the old query before any #section. */
export function movedTo(from: MovedPath, search = ''): string {
	const [path, hash] = MOVED[from].split('#');
	return path + search + (hash ? `#${hash}` : '');
}

// The Worship workspace moved from /worship to /worship-team (decided 2026-12-09) so /worship can
// become a public page. Only the CHILDREN redirect for good (308: old emails link to
// /worship/<file id> and /worship/news); the redirect carries no sign-in state, so the new
// route's own guard still decides who may read. /worship itself is the public page, but while
// the hub setting `bandRota` is off (src/lib/worship-public.ts) it is a TEMPORARY 307 to the
// workspace (src/routes/(public)/worship/+page.server.ts): never make that permanent. docs/REFERENCE.md "Worship team".
export const WORSHIP_TEAM = '/worship-team';

/** The new address of an old /worship child (`rest` is 'order', 'news' or a file id), query kept. */
export function worshipMovedTo(rest: string, search = ''): string {
	return `${WORSHIP_TEAM}/${encodeURIComponent(rest)}${search}`;
}

/** The temporary address of /worship itself. */
export function worshipRootTo(search = ''): string {
	return `${WORSHIP_TEAM}${search}`;
}
