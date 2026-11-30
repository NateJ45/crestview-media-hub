// "Help for this job" (src/lib/help-links.ts) from the live data: the wiki pages and the help
// cards. Read only; a failure to read either just means no help row, never a broken page.
import { pickHelp, type HelpLink } from '#lib/help-links.js';
import type { WikiPageSummary } from '#lib/wiki/types.js';
import { listPanicRecords } from './panic-cards.js';
import { listPages } from './wiki.js';

export async function helpFor(
	db: D1Database,
	jobs: string[],
	opts: { exclude?: string[]; pages?: WikiPageSummary[] } = {}
): Promise<HelpLink[]> {
	if (!jobs.length) return [];
	try {
		const [pages, cards] = await Promise.all([opts.pages ?? listPages(db), listPanicRecords(db)]);
		return pickHelp({
			jobs,
			pages,
			cards: cards.map((c) => ({
				slug: c.slug,
				title: c.title,
				job: c.job,
				archived: c.archived
			})),
			exclude: opts.exclude
		});
	} catch {
		return [];
	}
}
