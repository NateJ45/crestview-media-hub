// What the frame shows as "current" while a page is on its way (docs/DESIGN.md "Feedback",
// docs/PERFORMANCE.md "The frame answers the press"). A click waits for the next page's data
// before anything in the page changes, so the sidebar, the phone bar and a tab strip mark the
// pressed item at once and the page follows. Pure, tested in nav-pending.spec.ts; the components
// pass `navigating.to?.url` and `page.url` from `$app/state`.
import { inAdmin } from './admin-nav.js';
import { inWorship } from './team.js';

/** The parts of an address these helpers read (`page.url` is a read-only URL). */
type Place = Pick<URL, 'origin' | 'pathname' | 'search' | 'href'>;

type Space = 'admin' | 'worship' | 'team';
const spaceOf = (path: string): Space =>
	inAdmin(path) ? 'admin' : inWorship(path) ? 'worship' : 'team';

/**
 * The path the sidebar and the phone bar light up: the page being opened, when it is in the
 * workspace on screen. A move to another workspace (My Sundays to Leaders) keeps the current
 * path until its data lands, because that frame is drawn from the other layout's data.
 */
export function shownPath(current: string, pending: string | null | undefined): string {
	if (!pending || pending === current) return current;
	return spaceOf(pending) === spaceOf(current) ? pending : current;
}

/**
 * The tab a strip lights up: the one being opened, if the visit under way goes to exactly one
 * of its tabs; else the page's own `current`. Tabs are links to a path, a path with a query
 * (`/admin/training?view=board`) or a query alone (`?mode=check`).
 */
export function shownTab(
	hrefs: readonly string[],
	current: string,
	here: Place,
	pending: Place | null | undefined
): string {
	if (!pending || pending.origin !== here.origin) return current;
	const want = pending.pathname + pending.search;
	const hits = hrefs.filter((h) => {
		try {
			const u = new URL(h, here.href);
			return u.origin === here.origin && u.pathname + u.search === want;
		} catch {
			return false;
		}
	});
	return hits.length === 1 ? hits[0] : current;
}

/**
 * Pages whose load records something when it is merely fetched (opening Team news clears its
 * "New" marker). A frame link to one never preloads its data on hover or touch: the fetch
 * waits for the click. Keep in step with the loads; nav-pending.spec.ts reads the sources.
 */
export const RECORDS_ON_OPEN: readonly string[] = ['/my/news', '/worship-team/news'];

/** The `data-sveltekit-preload-data` value for a frame link: "off" for the pages above. */
export const preloadData = (href: string): 'off' | undefined =>
	RECORDS_ON_OPEN.includes(href.split(/[?#]/)[0]) ||
	/^\/(my|worship-team)\/news\/[^/?#]+/.test(href)
		? 'off'
		: undefined;
