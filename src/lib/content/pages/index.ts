// The code defaults for the public pages: today's pages as blocks. The loader
// (src/lib/server/public-pages.ts) uses these whenever no stored page is shown.
import type { PageMeta } from '#lib/blocks/types.js';
import { homePage } from './home';
import { avPage } from './av';
import { creativePage } from './creative';
import { learnPage } from './learn';
import { tryPage } from './try';
import { watchPage } from './watch';
import { worshipPage } from './worship';

export const PAGE_SLUGS = ['home', 'av', 'learn', 'watch', 'try', 'creative', 'worship'] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];

/** Each page's name in plain words and its address. */
export const PAGE_INFO: { slug: PageSlug; label: string; path: string }[] = [
	{ slug: 'home', label: 'Home', path: '/' },
	{ slug: 'av', label: 'AV Team', path: '/av' },
	{ slug: 'learn', label: 'Learn', path: '/learn' },
	{ slug: 'watch', label: 'Watch live', path: '/watch' },
	{ slug: 'try', label: 'Try a Sunday', path: '/try' },
	{ slug: 'creative', label: 'Creative team', path: '/creative' },
	{ slug: 'worship', label: 'Worship', path: '/worship' }
];

const builders: Record<PageSlug, () => PageMeta> = {
	home: homePage,
	av: avPage,
	learn: learnPage,
	watch: watchPage,
	try: tryPage,
	creative: creativePage,
	worship: worshipPage
};

export const isPageSlug = (s: string): s is PageSlug => Object.hasOwn(builders, s);

/** A fresh copy of the page as the code has it (safe to change). */
export function defaultPage(slug: PageSlug): PageMeta {
	return builders[slug]();
}
