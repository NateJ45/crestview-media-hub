// The few questions the hub answers outright. A small parser: anything it does not understand
// returns null and is searched as words. Pure (intents.spec.ts).
import { jobName } from '#lib/catalog.js';
import { comingSunday, dateInQuery } from './dates.js';
import { fold, queryWords } from './text.js';
import type { SynonymGroup } from './text.js';

export type JobWord = 'Sound' | 'ProPresenter' | 'Camera' | 'Stream' | 'Photo' | 'Video';

export type Intent =
	| { intent: 'next-sunday' }
	| { intent: 'who-on'; job: JobWord | null; date: string }
	| { intent: 'next-meeting' }
	| { intent: 'my-training' }
	| { intent: 'open-faults' };

const JOB_SEEDS: Record<JobWord, string[]> = {
	Sound: ['sound', 'audio'],
	ProPresenter: ['propresenter', 'pro presenter', 'pp', 'slides'],
	Camera: ['camera', 'cameras'],
	Stream: ['stream', 'livestream'],
	Photo: ['photo', 'photos', 'photography'],
	Video: ['video']
};

/** The job a query names, by its own words or an alias a coordinator added to one of them. */
export function jobIn(query: string, groups: SynonymGroup[]): JobWord | null {
	const q = ` ${queryWords(query).join(' ')} `;
	const norm = (w: string) => queryWords(w).join(' ');
	for (const [job, seeds] of Object.entries(JOB_SEEDS) as [JobWord, string[]][]) {
		// The job's name today counts as much as the stored word's seeds.
		const all = new Set([...seeds, norm(jobName(job))]);
		for (const g of groups) {
			const words = g.words.map(norm);
			if (words.some((w) => seeds.includes(w))) words.forEach((w) => all.add(w));
		}
		for (const w of all) if (w && q.includes(` ${w} `)) return job;
	}
	return null;
}

export function parseIntent(
	query: string,
	today: string,
	groups: SynonymGroup[] = []
): Intent | null {
	const q = fold(query)
		.replace(/['’]/g, '')
		.replace(/[?!.,]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	if (!q || q.length > 80) return null;

	if (/^(open|current) (faults?|problems)$|^faults? open$|^whats broken$/.test(q))
		return { intent: 'open-faults' };
	if (/^(my )?(next )?training$|what am i trained|am i trained|^my training/.test(q))
		return /^training$/.test(q) ? null : { intent: 'my-training' };
	if (/(when|what time).*(meeting|rehearsal)|next (team )?(meeting|rehearsal)/.test(q))
		return { intent: 'next-meeting' };
	if (
		/my next (sunday|shift|turn|job|week)|when am i (next|on|serving|scheduled)|when do i (serve|work)( next)?/.test(
			q
		)
	)
		return { intent: 'next-sunday' };

	const who = /^who(s| is| are)? (is |are )?(on|doing|running|serving|has|covering)\b/.test(q);
	if (who) {
		const job = jobIn(q, groups);
		const hit = dateInQuery(q, today);
		// "who is on" needs a job or a day: otherwise it is just words.
		if (!job && !hit && !/\bsunday\b/.test(q)) return null;
		return { intent: 'who-on', job, date: hit?.date ?? comingSunday(today) };
	}
	return null;
}
