// Where a link sent outside the hub lands: an email button, a calendar entry. One place, so
// every link names the page that answers it (flow audit package 9, round 2 finding 3).
// member-links.spec.ts checks that each one is a real page its reader may open.

/** The team page of one day (the Creative brief for someone without the booth). */
export const sundayPath = (date: string) => `/my/this-sunday?date=${date}`;
export const SWAP_PATH = '/my/swap';
export const OPEN_JOBS_PATH = '/my/open-jobs';
/** A GET here goes to the shoot board or the item's own page, by who is signed in. */
export const kitPath = (itemId?: string) =>
	itemId ? `/my/kit?item=${encodeURIComponent(itemId)}` : '/my/kit';
export const DIGEST_PATH = '/my/for-you';
export const YEAR_PATH = '/my/story?range=year';
