// Where an old leader page now lives (step 11: leader pages move onto the page they are about).
// Each old address keeps a `+page.server.ts` whose load answers `redirect(308, ...)` with the
// address one of these functions builds, so a bookmark, a mail link or a chat link still lands.
// Every function is pure (an address in, an address out), keeps the query, and drops a key that
// starts with `/` (a form action name, never a view). Add your page below; small edits only.

import { isServiceDate } from './service-page.js';

/** Keep the query of `url`, minus the keys that start with `/`, on `to`. */
export function keepQuery(to: string, url: URL): string {
	const q = new URLSearchParams();
	for (const [k, v] of url.searchParams) if (!k.startsWith('/')) q.append(k, v);
	const s = q.toString();
	return s ? `${to}?${s}` : to;
}

/** /admin/shoots is the leader part of /my/shoots (`?new=1`, a chat prefill and the rest carry over). */
export const shootsForward = (url: URL): string => keepQuery('/my/shoots', url);

/**
 * /admin/requests is the board on /my/requests. Its default view was the board, so a bare address
 * asks for `?view=board`; `?view=mine` is /my/requests' own default and is dropped; any other
 * `view` was the board on the old page and still is. A person with no board just gets their list.
 */
export function requestsForward(url: URL): string {
	const q = new URLSearchParams();
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'view') q.append(k, v);
	if (url.searchParams.get('view') !== 'mine') q.set('view', 'board');
	const s = q.toString();
	return s ? `/my/requests?${s}` : '/my/requests';
}

/**
 * /admin/news is the leaders' list on /my/news (`?manage=1`; the feed owns `?view=`, `?q=` and
 * `?sort=`, so none of those are carried). The old page read no query. The worship leader, who has
 * no wider news right, finds the same list on /worship-team/news, where their news lives.
 */
export function newsListForward(_url: URL, worshipOnly = false): string {
	return `${worshipOnly ? '/worship-team/news' : '/my/news'}?manage=1`;
}

/** /admin/prep/series is the leaders' view of /my/series (`?view=manage`). */
export function seriesForward(url: URL): string {
	const q = new URLSearchParams();
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'view') q.append(k, v);
	q.set('view', 'manage');
	return `/my/series?${q.toString()}`;
}

/** /admin/creative joined Needs you (one list for AV and Creative, `?shut=` kept). */
export const creativeNeedsForward = (url: URL): string => keepQuery('/admin', url);

/**
 * /admin/schedule and /admin/creative/schedule are Many weeks (`/my/schedule`). Someone who may
 * change the rota (`opensDesk`, schedule-link.ts) lands on its Edit switch as before (`?edit=1`, the
 * `layout` and `service` keys the desk reads kept). Anyone else (a pastor who may read the rota)
 * lands on Many weeks, `?view=weeks`, with a date kept: `week` and `date` both mean `date`, and the
 * desk's own keys (`edit`, `layout`, `service`, `view`) are dropped because Many weeks has no use for them.
 */
export function scheduleForward(url: URL, opensDesk: boolean): string {
	const q = new URLSearchParams();
	const asked = [url.searchParams.get('date'), url.searchParams.get('week')].find((d) =>
		/^\d{4}-\d{2}-\d{2}$/.test(d ?? '')
	);
	for (const [k, v] of url.searchParams) {
		if (k.startsWith('/') || k === 'week' || k === 'date') continue;
		if (opensDesk ? k !== 'edit' : !['edit', 'layout', 'service', 'view'].includes(k))
			q.append(k, v);
	}
	if (opensDesk) q.set('edit', '1');
	else {
		q.set('view', 'weeks');
		if (asked) q.set('date', asked);
	}
	return `/my/schedule?${q}`;
}

/**
 * /admin/draft is the Suggestions panel on Many weeks: `?weeks=` is kept, `suggest=1` opens the
 * panel. The saved practice rota that page also held has no screen any more.
 */
export function draftForward(url: URL): string {
	const q = new URLSearchParams({ view: 'weeks', suggest: '1' });
	const weeks = url.searchParams.get('weeks');
	if (weeks) q.set('weeks', weeks);
	return `/my/schedule?${q}`;
}

/** /admin/rota-check (removed 2026-12-09) is Many weeks; its query is dropped. */
export const rotaCheckForward = (): string => '/my/schedule?view=weeks';

/**
 * /admin/events is the Manage view of /my/events: the query is kept (`?crew=<id>` opens that event's
 * crew, `?new=1` the add sheet) and `tab=manage` says which view, unless the old address asked for one.
 */
export function eventsForward(url: URL): string {
	const to = keepQuery('/my/events', url);
	return url.searchParams.has('tab') ? to : keepQuery('/my/events', withTab(url, 'manage'));
}

/** /admin/meetings is the Meetings view of /my/events (the editor at /admin/meetings/<slug> stays). */
export const meetingsForward = (url: URL): string =>
	keepQuery('/my/events', withTab(url, 'meetings'));

/** `url` with `?tab=` set to `tab` (replacing any other). */
function withTab(url: URL, tab: string): URL {
	const u = new URL(url);
	u.searchParams.set('tab', tab);
	return u;
}

/**
 * /admin/worship/band (the band desk) is the band's seats on the service page and Many weeks.
 * `?day=<yyyy-MM-dd>` (a notice's "Open the Schedule") is that date's page on its People tab; no
 * day, or a day that is not a date, is Many weeks. Any other key is kept; the old desk read only `day`.
 */
export function bandDeskForward(url: URL): string {
	const day = url.searchParams.get('day') ?? '';
	const rest = new URL(url);
	rest.searchParams.delete('day');
	if (isServiceDate(day)) {
		rest.searchParams.set('tab', 'people');
		return keepQuery(`/my/schedule/${day}`, rest);
	}
	rest.searchParams.set('view', 'weeks');
	return keepQuery('/my/schedule', rest);
}

/** /admin/setup/places ("Who's on", for a team added in the hub) is Many weeks; it read no query. */
export const placesForward = (): string => '/my/schedule?view=weeks';

/** The date keys an old worship or prep link used for "this date"; the first that is a date wins. */
const DATE_KEYS = ['date', 'sunday', 'day'];
const DOC_KEYS = ['doc', 'id', 'file'];

/** The date an old link names, or null. */
export function datedBy(url: URL): string | null {
	for (const k of DATE_KEYS) {
		const v = url.searchParams.get(k) ?? '';
		if (isServiceDate(v)) return v;
	}
	return null;
}

/** The worship file an old link names (`?doc=`), or ''. The load looks up its date. */
export const docNamedBy = (url: URL): string =>
	DOC_KEYS.map((k) => url.searchParams.get(k) ?? '').find(Boolean) ?? '';

/** The service page's Files for a date (or the next service day), keeping any other query key. */
function filesOn(url: URL, date: string | null): string {
	const rest = new URL(url);
	for (const k of [...DATE_KEYS, ...DOC_KEYS]) rest.searchParams.delete(k);
	rest.searchParams.set('tab', 'files');
	return keepQuery(`/my/schedule/${date ?? 'next'}`, rest);
}

/**
 * /admin/worship, for someone who manages the files (`worship.manage`): the Files of the service
 * page for the date the link names, else the date of the file it names (`docDate`, looked up by
 * the load), else the next service day. Nobody used a query on it; these keys are the ones a
 * notice would most likely carry.
 */
export const worshipForward = (url: URL, docDate: string | null = null): string =>
	filesOn(url, datedBy(url) ?? docDate);

/** /admin/worship for the people who read the files and cannot open a service page: Church overview. */
export const WORSHIP_READ_FORWARD = '/admin/staff#files';

/** /admin/prep: the Files of the date it names, else of the next service day. */
export const prepForward = (url: URL): string => filesOn(url, datedBy(url));

/**
 * /admin/clips and /admin/content/social/clips: "Clips to OK" on Church overview for whoever can
 * open it (`staff.overview`); the Creative leader cannot, and goes to the Social desk, which gives
 * and takes back the OK on a week's clips.
 */
export const clipsForward = (url: URL, toOverview: boolean): string =>
	toOverview ? `${keepQuery('/admin/staff', url)}#clips` : keepQuery('/my/social', url);

/** A worship People view on /my/team/people: the old page's other query keys kept, `team` and `view` set. */
function worshipPeople(url: URL, view: 'band' | 'choir'): string {
	const q = new URLSearchParams();
	for (const [k, v] of url.searchParams)
		if (!k.startsWith('/') && k !== 'team' && k !== 'view') q.append(k, v);
	q.set('team', 'worship');
	q.set('view', view);
	return `/my/team/people?${q}`;
}

/** /admin/worship/band/people is the Band view of People (`?team=worship&view=band`). */
export const bandPeopleForward = (url: URL): string => worshipPeople(url, 'band');

/** /admin/worship/band/choir is the Choir view of People (`?team=worship&view=choir`). */
export const choirForward = (url: URL): string => worshipPeople(url, 'choir');

/**
 * /admin/new-people and /admin/worship/band/enquiries are parts of Sign-ups (`/admin/enquiries`):
 * `?view=weeks` and `?view=band`. Every other key carries over (`team` and the rest); a `view` on
 * the old address meant nothing there, so the part always wins.
 */
function signupsPart(url: URL, view: 'weeks' | 'band'): string {
	const q = new URLSearchParams();
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'view') q.append(k, v);
	q.set('view', view);
	return `/admin/enquiries?${q}`;
}
export const newPeopleForward = (url: URL): string => signupsPart(url, 'weeks');
export const bandEnquiriesForward = (url: URL): string => signupsPart(url, 'band');

/**
 * /admin/people/team, /admin/content/teams, /admin/people/under-18 and /admin/people/children are parts of
 * Roles and teams and of Safeguarding: the part is `?view=`, every other key carries over (the old pages
 * read none), and a `view` on the old address meant nothing there, so the part always wins.
 */
function partOf(to: string, view: string, url: URL): string {
	const q = new URLSearchParams();
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'view') q.append(k, v);
	q.set('view', view);
	return `${to}?${q}`;
}
export const yourTeamForward = (url: URL): string => partOf('/admin/people/roles', 'team', url);
export const manageTeamsForward = (url: URL): string => partOf('/admin/people/roles', 'teams', url);
export const under18Forward = (url: URL): string =>
	partOf('/admin/people/safeguarding', 'under-18', url);
export const childrenForward = (url: URL): string =>
	partOf('/admin/people/safeguarding', 'children', url);

/** The Roster view of a team on /my/team/people: the old page's other keys kept (`add`, `from`), `team` and `view` set. */
function rosterView(url: URL, team: 'av' | 'creative'): string {
	const q = new URLSearchParams({ team, view: 'roster' });
	for (const [k, v] of url.searchParams)
		if (!k.startsWith('/') && k !== 'team' && k !== 'view') q.append(k, v);
	return `/my/team/people?${q}`;
}

/** /admin/people (the list; a person's own page stays) is the AV Roster view of People. */
export const rosterForward = (url: URL): string => rosterView(url, 'av');

/** /admin/creative/people is the Creative Roster view of People. */
export const creativeRosterForward = (url: URL): string => rosterView(url, 'creative');

/** /admin/gear is the leaders' part of /my/gear (add, edit, archive, Archived): the query carries over. */
export const gearForward = (url: URL): string => keepQuery('/my/gear', url);

/** /admin/faults is the Faults tab of Gear (`?item=` carries over). */
export const faultsForward = (url: URL): string => keepQuery('/my/gear/faults', url);

/**
 * /admin/training is Team training (`/my/learn/team`). Its views keep their meaning: the board is
 * `?view=board` (`job=` carried), `?view=courses` is now `?view=passed`, and the table, the old
 * default, is `?view=levels`. Every other key carries over.
 */
export function trainingForward(url: URL): string {
	const asked = url.searchParams.get('view');
	const q = new URLSearchParams({
		view: asked === 'board' ? 'board' : asked === 'courses' ? 'passed' : 'levels'
	});
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'view') q.append(k, v);
	return `/my/learn/team?${q}`;
}

/** /admin/training/assigned is the Assigned view of Team training (`give=` opens its Give sheet). */
export function assignedForward(url: URL): string {
	const q = new URLSearchParams({ view: 'assigned' });
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'view') q.append(k, v);
	return `/my/learn/team?${q}`;
}

/**
 * /admin/gear/map, /admin/gear/plans and /admin/panic (the list pages; their editors stay) are the
 * leaders' view (`?view=manage`) of the team's Booth map page and of the help page. The old pages read
 * no query of their own except the plans page's `map` and `name` ("Start a plan"), so every other key
 * carries over and the view always wins. Plans land on the page's `#plans` section.
 */
function manageView(to: string, url: URL, hash = ''): string {
	const q = new URLSearchParams({ view: 'manage' });
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'view') q.append(k, v);
	return `${to}?${q}${hash}`;
}
export const boothMapsForward = (url: URL): string => manageView('/my/gear/map', url);
export const boothPlansForward = (url: URL): string => manageView('/my/gear/map', url, '#plans');
export const helpCardsForward = (url: URL): string => manageView('/my/help', url);

/**
 * /admin/courses, /admin/courses/review, /admin/paths, /admin/checklists, /admin/wiki/library and
 * /admin/content/links (the list pages; their editors stay) are kinds of Academy editing
 * (`/admin/wiki?kind=`). Every other key carries over (the documents list keeps its own `view=`); a
 * `kind` on the old address meant nothing there, so the kind always wins.
 */
export function academyEditingForward(
	url: URL,
	kind: 'courses' | 'questions' | 'paths' | 'checklists' | 'documents' | 'links'
): string {
	const q = new URLSearchParams({ kind });
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'kind') q.append(k, v);
	return `/admin/wiki?${q}`;
}

/**
 * /admin/emails/history and /admin/creative/emails are views of the one emails page
 * (`/admin/emails?view=`). Every other key carries over; the Creative preview's `person` is
 * `creativePerson` there (the emails page keeps `person` for its own picker), and the view always wins.
 */
export function emailsViewForward(url: URL, view: 'history' | 'creative'): string {
	const q = new URLSearchParams({ view });
	for (const [k, v] of url.searchParams) {
		if (k.startsWith('/') || k === 'view') continue;
		q.append(view === 'creative' && k === 'person' ? 'creativePerson' : k, v);
	}
	return `/admin/emails?${q}`;
}

/**
 * /admin/content/brand/files (the brand kit's files shelf) is the "Files" section under the Logos list
 * (`/admin/content/brand/logos#files`), next to the list whose File field picks them. The old page read
 * no query of its own, so every key carries over.
 */
export function brandFilesForward(url: URL): string {
	const q = new URLSearchParams();
	for (const [k, v] of url.searchParams) if (!k.startsWith('/')) q.append(k, v);
	return `/admin/content/brand/logos${q.size ? `?${q}` : ''}#files`;
}

/**
 * /admin/pages, /admin/content/jobs and /admin/content/social (the list pages; their editors stay)
 * are views of Website and words (`/admin/content?show=`). The old pages read no query of their own,
 * so every other key carries over and the view always wins.
 */
export function websiteWordsForward(url: URL, show: 'pages' | 'jobs' | 'social'): string {
	const q = new URLSearchParams({ show });
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'show') q.append(k, v);
	return `/admin/content?${q}`;
}

/**
 * /admin/search, /admin/speed, /admin/chat and /admin/logs are parts of Hub upkeep
 * (`/admin/feedback?show=`). None of the old pages read a query of its own (the logs' search and
 * choice, the chat rooms and the search words are on the page), so every other key carries over
 * and the part always wins.
 */
export function upkeepForward(url: URL, show: 'search' | 'speed' | 'chat' | 'logs'): string {
	const q = new URLSearchParams({ show });
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'show') q.append(k, v);
	return `/admin/feedback?${q}`;
}

/**
 * /admin/health, /admin/creative/health and /admin/songs are parts of Reports (`/admin/report?show=`).
 * The report keeps `view` (Trends, Cover...), so the AV health's own `view` (Load or Planning) is
 * `healthView` there; `year` and the song log's `from` and `to` carry over as they were. `show` and
 * `team` meant nothing on the old pages, so the part (and, for Creative, the team) always wins.
 */
export function healthForward(url: URL): string {
	const q = new URLSearchParams({ show: 'health' });
	for (const [k, v] of url.searchParams) {
		if (k.startsWith('/') || k === 'show' || k === 'team') continue;
		q.append(k === 'view' ? 'healthView' : k, v);
	}
	return `/admin/report?${q}`;
}

export function creativeHealthForward(url: URL): string {
	const q = new URLSearchParams({ show: 'health', team: 'creative' });
	for (const [k, v] of url.searchParams)
		if (!k.startsWith('/') && k !== 'show' && k !== 'team') q.append(k, v);
	return `/admin/report?${q}`;
}

export function songsForward(url: URL): string {
	const q = new URLSearchParams({ show: 'songs' });
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'show') q.append(k, v);
	return `/admin/report?${q}`;
}

/**
 * /admin/setup/jobs is the Jobs part of Rota setup (`/admin/setup?show=jobs`). The old page read
 * no query of its own, so every other key carries over and the part always wins.
 */
export function setupJobsForward(url: URL): string {
	const q = new URLSearchParams({ show: 'jobs' });
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'show') q.append(k, v);
	return `/admin/setup?${q}`;
}

/**
 * /admin/content/settings ("Links and checks") and /admin/setup/integrations ("Booth links") are
 * parts of Switches (`/admin/switches?show=`). Neither old page read a query of its own, so every
 * other key carries over and the part always wins. The address's `#` target is kept by the browser.
 */
export function switchesPartForward(url: URL, show: 'links' | 'booth'): string {
	const q = new URLSearchParams({ show });
	for (const [k, v] of url.searchParams) if (!k.startsWith('/') && k !== 'show') q.append(k, v);
	return `/admin/switches?${q}`;
}
