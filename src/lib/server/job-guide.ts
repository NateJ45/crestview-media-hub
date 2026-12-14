// "How your job works" on This Sunday: for each job the viewer holds that day, the job's own
// words (what it is, what a Sunday looks like, tips: the job wording, src/lib/job-wording.ts) and
// the guide for that job and service, parsed for reading in place (the same guide the checklist
// opens: guideForJob). Read only. Never throws: a job always keeps its words, and a guide that
// cannot be read is simply not there.
import { jobName } from '#lib/catalog.js';
import type { JobKey } from '#lib/content/hub.js';
import { parseWiki } from '#lib/editor/markdown.js';
import type { ParsedDoc } from '#lib/editor/types.js';
import { isJobKey, tipsOf } from '#lib/job-wording.js';
import { guideForJob } from '#lib/wiki/sections.js';
import type { WikiPageSummary } from '#lib/wiki/types.js';
import { getJobWording } from './job-wording.js';
import { assetIdsIn, assetSizes, getPageBySlug } from './wiki.js';

/** At most this many jobs get a guide on the page (someone on two jobs sees both). */
export const JOB_GUIDES_MAX = 2;

export interface JobGuide {
	key: JobKey;
	/** The role as the rota says it ("Sound", "ProPresenter"). */
	name: string;
	service: string;
	/** What the job is. */
	text: string;
	/** What a Sunday looks like for it. */
	when: string;
	/** Tips for doing it well, at most five. */
	tips: string[];
	/** The guide to read in place, or null (none written, or the viewer has no guides). */
	guide: {
		slug: string;
		title: string;
		doc: ParsedDoc;
		sizes: Record<string, { width: number; height: number }>;
		/** A rough reading time (200 words a minute, at least one). */
		minutes: number;
	} | null;
}

async function readGuide(
	db: D1Database,
	pages: WikiPageSummary[],
	job: string,
	service: string
): Promise<JobGuide['guide']> {
	try {
		const pick = guideForJob(pages, job, service);
		if (!pick) return null;
		const full = await getPageBySlug(db, pick.slug);
		if (!full || !full.body.trim()) return null;
		return {
			slug: full.slug,
			title: full.title,
			doc: parseWiki(full.body),
			sizes: await assetSizes(db, assetIdsIn(full.body)),
			minutes: Math.max(1, Math.round(full.body.split(/\s+/).filter(Boolean).length / 200))
		};
	} catch {
		return null;
	}
}

/**
 * The guides for these jobs, one per job (the first service it is held on), in the order given.
 * `pages` is the guide list when the caller may read guides (guides.read), else null: the job's
 * words still show, without a guide.
 */
export async function loadJobGuides(
	db: D1Database,
	jobs: { tone: string; role: string; service: string }[],
	pages: WikiPageSummary[] | null
): Promise<JobGuide[]> {
	const seen = new Set<string>();
	const mine = jobs.filter((j) => isJobKey(j.tone) && !seen.has(j.tone) && !!seen.add(j.tone));
	if (!mine.length) return [];
	const [words, guides] = await Promise.all([
		getJobWording(db),
		Promise.all(
			mine
				.slice(0, JOB_GUIDES_MAX)
				.map((j) => (pages ? readGuide(db, pages, j.tone, j.service) : null))
		)
	]);
	return mine.slice(0, JOB_GUIDES_MAX).map((j, i) => {
		const w = words[j.tone as JobKey];
		return {
			key: j.tone as JobKey,
			name: jobName(j.role),
			service: j.service,
			text: w.text,
			when: w.when,
			tips: tipsOf(w),
			guide: guides[i]
		};
	});
}
