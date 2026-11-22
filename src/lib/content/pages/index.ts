// The code defaults for the public pages: today's pages as blocks. The loader
// (src/lib/server/public-pages.ts) uses these whenever no stored page is shown.
import type { PageMeta } from '#lib/blocks/types.js';
import { getInvolvedPage } from './get-involved';
import { homePage } from './home';
import { jobsPage } from './jobs';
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
	'try'
] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];

const builders: Record<PageSlug, () => PageMeta> = {
	home: homePage,
	jobs: jobsPage,
	sunday: sundayPage,
	'get-involved': getInvolvedPage,
	learn: learnPage,
	watch: watchPage,
	team: teamPage,
	try: tryPage
};

export const isPageSlug = (s: string): s is PageSlug => Object.hasOwn(builders, s);

/** A fresh copy of the page as the code has it (safe to change). */
export function defaultPage(slug: PageSlug): PageMeta {
	return builders[slug]();
}
