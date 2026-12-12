// Public addresses that are now sections of another page. Their routes answer 308 with the
// query kept (src/routes/(public)/<old>/+server.ts), so old emails, bookmarks and links in
// stored pages still land in the right place. DESIGN.md "Public shell".

export const MOVED = {
	// The AV sections moved off home to /av when home became the three-team front door (2026-12-09).
	'/jobs': '/av#jobs',
	'/sunday': '/av#sunday',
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

/**
 * The sections home had while it was the AV page, now on /av. A hash never reaches the server, so
 * home forwards these in the browser (`avHashTo`, called from the home page): QR codes, old emails
 * and stored links to `/#jobs` still land on the AV Team page. `join` and `questions` stay: home
 * has its own.
 */
export const AV_HASHES = [
	'why',
	'jobs',
	'bench',
	'path',
	'sunday',
	'shadow',
	'moments',
	'team',
	'perks',
	'roles'
] as const;

/**
 * Old AV ids that are no longer a block of their own (public lift step 9, 2026-12-12): the section whose
 * element carries the id now, so the link still lands sensibly. `bench` is the jobs deck, `path`, `shadow`
 * and `moments` sit in the first-Sunday section (ControlRoomBlock, FirstSundayBlock).
 */
export const AV_INSIDE: Readonly<Record<string, string>> = {
	bench: 'jobs',
	path: 'sunday',
	shadow: 'sunday',
	moments: 'sunday'
};

/**
 * Home sections taken off the page on 2026-12-12 ("A year at Crestview" and the figures band):
 * where an old link to one now lands. Used only when the page has no element with that id, so a
 * stored copy of home that still carries the block keeps it. `pictures` goes to the Creative
 * page's gallery; `numbers` has no other home, so it is simply dropped (the page stays put).
 */
export const HOME_GONE_HASHES: Readonly<Record<string, string | null>> = {
	pictures: '/creative#gallery',
	numbers: null
};

/** Where an old home hash now lives, or null when home still has it (or it has no new place). */
export function avHashTo(hash: string, search = ''): string | null {
	const id = hash.replace(/^#/, '');
	if ((AV_HASHES as readonly string[]).includes(id)) return `/av${search}#${id}`;
	const gone = HOME_GONE_HASHES[id];
	if (!gone) return null;
	const [path, section] = gone.split('#');
	return `${path}${search}#${section}`;
}

// The Worship workspace moved from /worship to /worship-team (decided 2026-12-09) so /worship is
// the public page (always on since 2026-12-09). Only the CHILDREN redirect (308: old emails link to
// /worship/<file id> and /worship/news); the redirect carries no sign-in state, so the new route's
// own guard still decides who may read. docs/REFERENCE.md "Worship team".
export const WORSHIP_TEAM = '/worship-team';

/** The new address of an old /worship child (`rest` is 'order', 'news' or a file id), query kept. */
export function worshipMovedTo(rest: string, search = ''): string {
	return `${WORSHIP_TEAM}/${encodeURIComponent(rest)}${search}`;
}
