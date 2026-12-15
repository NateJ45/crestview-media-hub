// The page shell: what `#main` shows while a page with no copy yet is on its way (docs/DESIGN.md
// "Page shell while a page loads"). A press lights the nav at once (nav-pending.ts); if the next
// page's data is not back within `SHELL_DELAY` ms, `ui/PageShell` draws that page's own title and
// a calm skeleton of its template, then gives way to the real page. Pure, tested in
// nav-shell.spec.ts; PageShell (in AppShell) passes `navigating` and `page` from `$app/state`.
import { adminPages } from './admin-nav.js';
import { guestWorkspace, teamWorkspace, worshipWorkspace } from './team.js';

/**
 * The shapes a signed-in page comes in. `list` rows, `dash` a band and a grid of cards,
 * `reading` a narrow column of text, `detail` a narrow column of cards beside a wide one, `plain`
 * a few lines (anything not listed). `none`: never a shell (print sheets, full-screen editors).
 */
export type ShellTemplate = 'list' | 'dash' | 'reading' | 'detail' | 'plain' | 'none';

/** How long a press waits for the data before the shell shows: a quick page never flashes it. */
export const SHELL_DELAY = 100;

/**
 * The route registry, first match wins. A pattern is a path whose `*` is one segment and whose
 * trailing `**` is any rest (none included). A new page needs a line only when `plain` is wrong
 * for it; keep the more specific lines above the general ones.
 */
export const SHELL_ROUTES: readonly (readonly [string, ShellTemplate])[] = [
	// Never a shell: full-screen editors (their own frame) and print sheets.
	['/admin/wiki/*', 'none'],
	['/admin/pages/*', 'none'],
	['/admin/gear/plans/*/sheet', 'none'],
	['/admin/gear/stickers', 'none'],
	['/my/next-sunday', 'none'],

	// Dashboards: a KPI band and headed cards.
	['/admin', 'dash'],
	['/admin/creative', 'dash'],
	['/admin/schedule', 'dash'],
	['/admin/creative/schedule', 'dash'],
	['/admin/health', 'dash'],
	['/admin/creative/health', 'dash'],
	['/admin/report', 'dash'],
	['/admin/speed', 'dash'],
	['/admin/training', 'dash'],
	['/admin/people', 'dash'],
	['/admin/recap', 'dash'],
	['/admin/live', 'dash'],
	['/admin/worship', 'dash'],
	['/admin/worship/band', 'dash'],
	['/admin/content', 'dash'],
	['/my', 'dash'],
	['/my/this-sunday', 'dash'],
	['/my/insights', 'dash'],
	['/my/learn', 'dash'],
	['/my/learn/progress', 'dash'],
	['/my/learn/team', 'dash'],
	['/my/office', 'dash'],
	['/worship-team', 'dash'],
	['/worship-team/band', 'dash'],

	// Reading pages: guides, lessons, news stories, help.
	['/wiki/library', 'list'],
	['/wiki/library/**', 'detail'],
	['/wiki/**', 'reading'],
	['/my/help/**', 'reading'],
	['/worship-team/help', 'reading'],
	['/my/learn/c/*/*', 'reading'],
	['/my/learn/panels/*', 'reading'],
	['/my/learn/practice/*', 'reading'],
	['/my/learn/terms', 'reading'],
	['/my/news/*', 'reading'],
	['/worship-team/news/*', 'reading'],
	['/my/faith', 'reading'],
	['/my/story', 'reading'],
	['/my/social/playbook', 'reading'],
	['/my/social/term', 'reading'],

	// Lists of the same kind of thing (the named pages under a detail route come first).
	['/admin/people/team', 'list'],
	['/admin/people/roles', 'list'],
	['/admin/people/children', 'list'],
	['/admin/people/safeguarding', 'list'],
	['/admin/people/under-18', 'list'],
	['/admin/media', 'list'],
	['/admin/enquiries', 'list'],
	['/admin/worship/band/enquiries', 'list'],
	['/admin/feedback', 'list'],
	['/admin/logs', 'list'],
	['/admin/faults', 'list'],
	['/admin/gear', 'list'],
	['/admin/news', 'list'],
	['/admin/emails', 'list'],
	['/admin/emails/history', 'list'],
	['/admin/events', 'list'],
	['/admin/requests', 'list'],
	['/admin/shoots', 'list'],
	['/admin/songs', 'list'],
	['/admin/checklists', 'list'],
	['/admin/courses', 'list'],
	['/admin/meetings', 'list'],
	['/admin/paths', 'list'],
	['/admin/panic', 'list'],
	['/admin/new-people', 'list'],
	['/admin/all', 'list'],
	['/admin/search', 'list'],
	['/admin/licences', 'list'],
	['/admin/wiki', 'list'],
	['/admin/wiki/library', 'list'],
	['/my/rota', 'list'],
	['/my/rota/month', 'list'],
	['/my/schedule', 'list'],
	['/my/schedule/month', 'list'],
	['/my/news', 'list'],
	['/my/events', 'list'],
	['/my/todos', 'list'],
	['/my/requests', 'list'],
	['/my/gear', 'list'],
	['/my/gear/upkeep', 'list'],
	['/my/gear/wishlist', 'list'],
	['/my/galleries', 'list'],
	['/my/shoots', 'list'],
	['/my/shoots/spots', 'list'],
	['/my/social', 'list'],
	['/my/social/reviews', 'list'],
	['/my/team', 'list'],
	['/my/team/people', 'list'],
	['/my/for-you', 'list'],
	['/my/learn/library', 'list'],
	['/my/learn/paths', 'list'],
	['/my/series', 'list'],
	['/worship-team/news', 'list'],
	['/worship-team/band/rota', 'list'],
	['/worship-team/band/crew', 'list'],
	['/worship-team/band/sets', 'list'],
	['/worship-team/band/practice', 'list'],
	['/search', 'list'],

	// One record: a person, a piece of kit, a gallery, a course.
	['/admin/people/*', 'detail'],
	['/admin/media/*', 'detail'],
	['/admin/gear/plans/*', 'detail'],
	['/admin/gear/map/*', 'detail'],
	['/admin/meetings/*', 'detail'],
	['/admin/courses/*', 'detail'],
	['/admin/checklists/*', 'detail'],
	['/admin/paths/*', 'detail'],
	['/admin/panic/*', 'detail'],
	['/admin/news/*', 'detail'],
	['/admin/emails/*', 'detail'],
	['/admin/content/*/*', 'detail'],
	['/admin/shoots/spots/*', 'detail'],
	['/my/gear/map/*/**', 'detail'],
	['/my/gear/*', 'detail'],
	['/my/galleries/*/**', 'detail'],
	['/my/shoots/spots/*', 'detail'],
	['/my/shoots/card/*', 'detail'],
	['/my/social/reviews/*', 'detail'],
	['/my/social/*', 'detail'],
	['/my/learn/c/*', 'detail'],
	['/my/recap/*', 'detail']
];

/** The signed-in areas a shell can appear in (the frame that draws it is AppShell). */
const IN_HUB = /^\/(admin|my|worship-team|wiki|search|welcome)(\/|$)/;

const tidy = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

/** Does `pattern` (see SHELL_ROUTES) match `path`? */
export function matchesRoute(pattern: string, path: string): boolean {
	const want = pattern.split('/').filter(Boolean);
	const have = tidy(path).split('/').filter(Boolean);
	for (let i = 0; i < want.length; i++) {
		if (want[i] === '**') return i === want.length - 1;
		if (i >= have.length) return false;
		if (want[i] !== '*' && want[i] !== have[i]) return false;
	}
	return want.length === have.length;
}

/** The template a page loads in; `plain` for any page the registry does not name. */
export function shellTemplate(pathname: string): ShellTemplate {
	const path = tidy(pathname);
	return SHELL_ROUTES.find(([p]) => matchesRoute(p, path))?.[1] ?? 'plain';
}

/**
 * The words the shell's header shows: the title of the nav item that was pressed. A leader page
 * gives its own page title (what its header will say); a team or worship nav item its label.
 * Null for anything else (a sub-page, a record): the header is then a quiet bar.
 */
export function shellTitle(pathname: string): string | null {
	const path = tidy(pathname);
	const admin = adminPages.find((p) => p.href === path);
	if (admin) return admin.title;
	for (const item of [...teamWorkspace, ...worshipWorkspace, ...guestWorkspace]) {
		if (item.href.split('?')[0] === path) return item.label;
	}
	return null;
}

/** The parts of a navigation PageShell reads (from `navigating`). */
export interface PendingVisit {
	to: { url: Pick<URL, 'origin' | 'pathname'>; route: { id: string | null } } | null;
	from: { route: { id: string | null } } | null;
}

/**
 * The shell for the visit under way, or null when there is none to draw: no visit, a visit to
 * the page on screen (only its query changes: a view of one page, view-param.ts), another site
 * or a public page, a hop between records of the same route (one person to the next keeps the
 * page and its list pane, ui/ListPane), or a `none` route.
 */
export function shellFor(
	here: Pick<URL, 'origin' | 'pathname'>,
	visit: PendingVisit | null | undefined
): { template: Exclude<ShellTemplate, 'none'>; title: string | null; path: string } | null {
	const to = visit?.to;
	if (!to || to.url.origin !== here.origin) return null;
	const path = tidy(to.url.pathname);
	if (path === tidy(here.pathname) || !IN_HUB.test(path)) return null;
	if (to.route.id && visit?.from?.route.id === to.route.id) return null;
	const template = shellTemplate(path);
	if (template === 'none') return null;
	return { template, title: shellTitle(path), path };
}
