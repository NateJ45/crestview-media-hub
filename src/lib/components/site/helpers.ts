// Pure helpers for the public shell (docs/DESIGN.md "Public shell"): which clicks open the
// Try a Sunday dialog, how the top corners react to scrolling, which Menu link is current and
// which section of the page the Dock marks.

import { liveJobNames } from '#lib/job-names.js';
import { pageDocks } from '#lib/content/hub.js';
import { BAND_JOBS, BAND_JOB_WORDS } from '#lib/band-jobs.js';
import { teamOfJob, type PublicTeam } from '#lib/content/teams.js';

/** The jobs a /try?job= link may name (the same keys as the form's radios). */
export const TRY_JOBS = [
	'any',
	'sound',
	'pp',
	'stream',
	'cam',
	'photo',
	'video',
	...BAND_JOBS
] as const;
export type TryJob = (typeof TRY_JOBS)[number];

/** Each choice by name, as the form's tiles and the thank-you receipt say it. */
export const TRY_JOB_NAMES: Record<TryJob, string> = liveJobNames(
	{
		any: 'Not sure yet',
		sound: 'Sound',
		pp: 'ProPresenter',
		stream: 'Stream',
		cam: 'Camera',
		photo: 'Photo',
		video: 'Video',
		...BAND_JOB_WORDS
	},
	// The form's plural, while the job keeps its built-in name.
	{ photo: 'Photos' }
);

const isSunday = (v: string) => {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
	const d = new Date(`${v}T12:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && d.getUTCDay() === 0;
};

/** "Sunday, December 13" for a picked Sunday (yyyy-mm-dd). */
export function sundayWords(iso: string): string {
	return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

export type ReceiptRow = { label: string; value: string };

/**
 * What the visitor asked for, as the thank-you's two rows: the job and the Sunday ("Any Sunday"
 * when none was picked). Null when the job is not one of the form's choices, so a thank-you
 * opened with no (or a made-up) choice draws no receipt. Never the visitor's name or contact.
 */
export function tryReceipt(
	job: string | null | undefined,
	sunday: string | null | undefined
): ReceiptRow[] | null {
	// One key or several, comma separated ("sound,cam"): known ones only, in form order.
	const asked = new Set((job ?? '').split(','));
	const jobs = TRY_JOBS.filter((j) => asked.has(j));
	if (!jobs.length) return null;
	const names = jobs.map((j) => TRY_JOB_NAMES[j]);
	const words =
		names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
	return [
		{ label: jobs.length > 1 ? 'Jobs' : 'Job', value: words },
		{ label: 'Sunday', value: sunday && isSunday(sunday) ? sundayWords(sunday) : 'Any Sunday' }
	];
}

/** Names the way the hub says them: "Pat", "Pat and Sam", "Pat, Sam and Lee". */
export const andList = (names: readonly string[]): string =>
	names.length < 2
		? (names[0] ?? '')
		: `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/**
 * "It has gone to Pat, Sam and Lee.": who a sent form went to, by the jobs asked for
 * (hub-mail.ts `enquiryRecipients`). One team: its leaders by name, so a visitor knows who to look
 * for. Several teams, or "Not sure yet": no names, because it went to more than one list.
 */
export function goneTo(
	job: string | null | undefined,
	leaders: Record<PublicTeam, readonly string[]>
): string {
	const asked = TRY_JOBS.filter((j) => (job ?? '').split(',').includes(j));
	const teams = [...new Set(asked.map(teamOfJob))];
	const names = teams.length === 1 && teams[0] ? leaders[teams[0]] : [];
	if (!names.length)
		return `It has gone to the ${teams.length > 1 ? 'leaders of each team you chose' : 'team leaders'}.`;
	return `It has gone to ${andList(names)}.`;
}

export interface ClickLike {
	button: number;
	metaKey: boolean;
	ctrlKey: boolean;
	shiftKey: boolean;
	altKey: boolean;
	defaultPrevented: boolean;
}
export interface AnchorLike {
	getAttribute(name: string): string | null;
}

/** The job named by a /try link's `?job=`, or 'any'. */
export function jobFromHref(href: string | null): TryJob {
	if (!href) return 'any';
	const q = new URL(href, 'https://hub.invalid').searchParams.get('job') ?? '';
	return (TRY_JOBS as readonly string[]).includes(q) ? (q as TryJob) : 'any';
}

/** The Sunday a /try link's `?sunday=` names (yyyy-mm-dd, a Sunday), or null. The server checks it again. */
export function sundayFromHref(href: string | null): string | null {
	if (!href) return null;
	const q = new URL(href, 'https://hub.invalid').searchParams.get('sunday') ?? '';
	return isSunday(q) ? q : null;
}

/**
 * True when a plain left click on this link should open the dialog instead of going to /try:
 * the link points at `/try` itself (not /try/thanks), nothing special was held, the link
 * opens in this tab, and we are not already on the /try pages.
 */
export function shouldOpenTry(e: ClickLike, a: AnchorLike, pathname: string): boolean {
	if (e.defaultPrevented || e.button !== 0) return false;
	if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
	if (pathname === '/try' || pathname.startsWith('/try/')) return false;
	const target = a.getAttribute('target');
	if (target && target !== '_self') return false;
	if (a.getAttribute('download') !== null) return false;
	const href = a.getAttribute('href');
	if (!href || !href.startsWith('/try')) return false;
	return new URL(href, 'https://hub.invalid').pathname === '/try';
}

export type Corners = 'top' | 'hidden' | 'pills';
/** Scrolled past this many pixels, the corners hide on the way down. */
export const HIDE_AFTER = 80;
const JITTER = 4;

/** The corners' state after a scroll from `lastY` to `y`. Small wobbles change nothing. */
export function nextCorners(prev: Corners, lastY: number, y: number): Corners {
	if (y <= HIDE_AFTER) return 'top';
	const d = y - lastY;
	if (d > JITTER) return 'hidden';
	if (d < -JITTER) return 'pills';
	return prev === 'top' ? 'hidden' : prev;
}

/** The path a page's Dock goes by: a preview wears the page it is drawing, no trailing slash. */
export function pagePath(pathname: string): string {
	return pathname.replace(/^\/preview\/(home$)?/, '/').replace(/\/+$/, '') || '/';
}

/**
 * Is the sign-up form under the Dock? `barTop` is where the bar's top edge rests, measured from the
 * top of the screen. True from the form's top edge passing it until the form's bottom edge has.
 */
export function formUnderDock(
	form: { top: number; bottom: number } | null | undefined,
	barTop: number
): boolean {
	return !!form && form.bottom > form.top && form.top < barTop && form.bottom > barTop;
}

/** Is this link the current page? Home only on `/`; others on their whole subtree. */
export function isCurrent(pathname: string, href: string): boolean {
	if (href === '/') return pathname === '/';
	return pathname === href || pathname.startsWith(href + '/');
}

/**
 * The home section in view: the last one (in page order) whose top has passed 40% of the
 * viewport, or '' while the visitor is still above the first. Drives the Dock's pill.
 */
export function currentSection(sections: { id: string; top: number }[], viewport: number): string {
	let here = '';
	for (const s of sections) if (s.top <= viewport * 0.4) here = s.id;
	return here;
}

/**
 * A page's sections that have no Dock item of their own belong to a neighbour, so at most one
 * Dock item is ever marked (each page's map is in hub.ts `pageDocks`). On home "why it matters"
 * belongs to none (the pill appears at Jobs), the pictures and the voices belong to "Sunday",
 * the questions and the open roles lead into "Join". Nothing is marked at the top of a page.
 */
export const dockOwner = (
	section: string,
	owner: Readonly<Record<string, string>> = pageDocks['/'].owner
): string => owner[section] ?? section;

/** The pages whose first block is the dark film hero: home and the three team pages. */
export const FILM_PAGES: readonly string[] = ['/', '/av', '/creative', '/worship'];

/** A film page, or the leaders' preview of one (`/preview/home`, `/preview/av`...). */
export function isFilmPage(pathname: string): boolean {
	const p = pathname.replace(/^\/preview\/home$/, '/').replace(/^\/preview\//, '/');
	return FILM_PAGES.includes(p);
}

/** The public page for a path, for the signed-in editor's pill (PAGE_INFO's paths). */
const PAGE_SLUG_BY_PATH: Record<string, string> = {
	'/': 'home',
	'/av': 'av',
	'/learn': 'learn',
	'/watch': 'watch',
	'/try': 'try',
	'/creative': 'creative',
	'/worship': 'worship'
};
export function editSlugFor(pathname: string): string | null {
	return PAGE_SLUG_BY_PATH[pathname.replace(/(.)\/+$/, '$1')] ?? null;
}

/** The page editor opened from the live page: on one section, and on the words picked there. */
export function editHref(slug: string, section = '', words = ''): string {
	const q = new URLSearchParams({ from: 'site' });
	if (section) q.set('section', section);
	if (words) q.set('words', words);
	return `/admin/pages/${slug}?${q}`;
}

/** Words highlighted on the page, cut to what the editor can look up: one line, at most 80 letters. */
export function pickedWords(selection: string): string {
	const lines = selection.split('\n').map((l) => l.replace(/\s+/g, ' ').trim());
	const first = lines.find((l) => l.length > 1) ?? '';
	return first.slice(0, 80).trim();
}

/**
 * Is this route one of the public pages (the `(public)` group: home, the inner pages, /try,
 * sign in)? There a waiting update never shows the "New version ready" notice: it is taken
 * quietly on the next navigation instead (UpdateNotice.svelte).
 */
export function isPublicRoute(routeId: string | null | undefined): boolean {
	return !!routeId && (routeId === '/(public)' || routeId.startsWith('/(public)/'));
}
