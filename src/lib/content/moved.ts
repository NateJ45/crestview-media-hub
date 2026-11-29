// Public addresses that are now sections of another page. Their routes answer 308 with the
// query kept (src/routes/(public)/<old>/+server.ts), so old emails, bookmarks and links in
// stored pages still land in the right place. DESIGN.md "Public shell".

export const MOVED = {
	'/jobs': '/#jobs',
	'/sunday': '/#sunday',
	'/get-involved': '/#join',
	'/team': '/sign-in'
} as const;
export type MovedPath = keyof typeof MOVED;

/** The new address, with the old query before any #section. */
export function movedTo(from: MovedPath, search = ''): string {
	const [path, hash] = MOVED[from].split('#');
	return path + search + (hash ? `#${hash}` : '');
}
