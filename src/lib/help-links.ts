// "Help for this job": up to three links beside the work (a checklist, This Sunday), picked
// from what already exists: the Academy guides tagged for the job or filed in its section, and
// the help cards (panic cards) for the job. Pure, no bindings. No titles live here: a job with
// nothing matching gets an empty list and the page shows nothing.
import { JOB_AREA } from './wiki/sections.js';
import type { WikiPageSummary } from './wiki/types.js';

export const HELP_MAX = 3;

export interface HelpLink {
	kind: 'guide' | 'card';
	title: string;
	href: string;
}

/** The guide section for each job: the four AV jobs have one, Photo and Video share Creative. */
const AREA: Record<string, string> = { ...JOB_AREA, photo: 'creative', video: 'creative' };

type Page = Pick<WikiPageSummary, 'slug' | 'title' | 'archivedAt' | 'jobs' | 'area' | 'position'>;
type Card = { slug: string; title: string; job: string; archived: boolean };

/**
 * Cards first (what to do when it goes wrong), then guides, taken turn about so a job with
 * both shows both. `exclude` holds slugs the page already links (the checklist's own guide).
 */
export function pickHelp(input: {
	jobs: string[];
	pages: Page[];
	cards: Card[];
	exclude?: string[];
	max?: number;
}): HelpLink[] {
	const { jobs, pages, cards, exclude = [], max = HELP_MAX } = input;
	const skip = new Set(exclude);
	const seen = new Set<string>();
	const guides: HelpLink[] = [];
	const helps: HelpLink[] = [];
	for (const job of [...new Set(jobs)]) {
		for (const c of cards) {
			if (c.archived || c.job !== job || seen.has(`c:${c.slug}`)) continue;
			seen.add(`c:${c.slug}`);
			helps.push({
				kind: 'card',
				title: c.title,
				href: `/my/help?card=${encodeURIComponent(c.slug)}`
			});
		}
		const area = AREA[job];
		const live = pages
			.filter((p) => !p.archivedAt && p.area !== 'course' && !skip.has(p.slug))
			.sort((a, b) => a.position - b.position);
		const tagged = live.filter((p) => p.jobs.includes(job));
		const inArea = live.filter(
			(p) => !!area && p.slug.startsWith(`${area}/`) && !p.jobs.includes(job)
		);
		// The section's front page only when nothing deeper matches.
		const front = tagged.length + inArea.length ? [] : live.filter((p) => p.slug === area);
		for (const p of [...tagged, ...inArea, ...front]) {
			if (seen.has(`g:${p.slug}`)) continue;
			seen.add(`g:${p.slug}`);
			guides.push({ kind: 'guide', title: p.title, href: `/wiki/${p.slug}` });
		}
	}
	const out: HelpLink[] = [];
	for (let i = 0; out.length < max && (i < helps.length || i < guides.length); i++) {
		if (helps[i] && out.length < max) out.push(helps[i]);
		if (guides[i] && out.length < max) out.push(guides[i]);
	}
	return out;
}
