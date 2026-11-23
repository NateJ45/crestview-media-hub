// The code defaults for the public pages: today's pages as blocks. The loader
// (src/lib/server/public-pages.ts) uses these whenever no stored page is shown.
import type { PageMeta } from '#lib/blocks/types.js';
import { getInvolvedPage } from './get-involved';
import { homePage } from './home';
import { jobsPage } from './jobs';
import { creativePage } from './creative';
import { learnPage } from './learn';
import { sundayPage } from './sunday';
import { teamPage } from './team';
import { tryPage } from './try';
import { watchPage } from './watch';

export const PAGE_SLUGS = [
	'home',
	'jobs',
	'sunday',
	'get-involved',
	'learn',
	'watch',
	'team',
	'try',
	'creative'
] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];

/** Each page's name in plain words and its address. */
export const PAGE_INFO: { slug: PageSlug; label: string; path: string }[] = [
	{ slug: 'home', label: 'Home', path: '/' },
	{ slug: 'jobs', label: 'The jobs', path: '/jobs' },
	{ slug: 'sunday', label: 'A Sunday', path: '/sunday' },
	{ slug: 'get-involved', label: 'Get involved', path: '/get-involved' },
	{ slug: 'learn', label: 'Learn', path: '/learn' },
	{ slug: 'watch', label: 'Watch live', path: '/watch' },
	{ slug: 'team', label: 'For the team', path: '/team' },
	{ slug: 'try', label: 'Try a Sunday', path: '/try' },
	{ slug: 'creative', label: 'Creative team', path: '/creative' }
];

const builders: Record<PageSlug, () => PageMeta> = {
	home: homePage,
	jobs: jobsPage,
	sunday: sundayPage,
	'get-involved': getInvolvedPage,
	learn: learnPage,
	watch: watchPage,
	team: teamPage,
	try: tryPage,
	creative: creativePage
};

export const isPageSlug = (s: string): s is PageSlug => Object.hasOwn(builders, s);

/** A fresh copy of the page as the code has it (safe to change). */
export function defaultPage(slug: PageSlug): PageMeta {
	return builders[slug]();
}
