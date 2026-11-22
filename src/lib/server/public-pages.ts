// The one entry point for a public page's blocks. Today every page comes from the code
// defaults (src/lib/content/pages). The page builder's stored pages will be read here,
// validated with validatePageMeta, and fall back to the default on any problem, so a bad
// or missing row can never break a public page.
import type { PageMeta } from '#lib/blocks/types.js';
import { defaultPage, type PageSlug } from '#lib/content/pages/index.js';

export type LoadedPage = { meta: PageMeta; source: 'code' };

export async function loadPage(slug: PageSlug): Promise<LoadedPage> {
	return { meta: defaultPage(slug), source: 'code' };
}
