// The published training links as a page sees them: `page.data.links` from the root layout,
// or the code defaults when there is none (tests, fixture mode, an error page).
import { DEFAULT_LINKS, type TrainingLinks } from '#lib/training-links.js';

export const linksOf = (data: object | null | undefined): TrainingLinks =>
	(data as { links?: TrainingLinks } | null | undefined)?.links ?? DEFAULT_LINKS;
