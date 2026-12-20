// The cheat sheets and Academy links for one shoot and job (`#lib/shoot-learning.js`), keeping only
// the guides and courses that are published now. Two small reads, titles only. Never throws: a
// failed read still gives the cheat sheets.
import {
	cheatSheets,
	learnHref,
	learnRefs,
	type LearnLink,
	type ShootLearning
} from '#lib/shoot-learning.js';
import type { SituationKey } from '#lib/shot-list.js';
import type { FieldCardJob } from '#lib/field-cards.js';
import { isGuestKey } from '#lib/worship-access.js';

export async function shootLearning(
	db: D1Database,
	i: {
		shoot: string;
		job: FieldCardJob;
		situations: readonly SituationKey[];
		/** The spot holder's key: practice is for people on a rota (`practice.play`). */
		person: string;
	}
): Promise<ShootLearning> {
	const sheets = cheatSheets(i.job, i.situations, i.shoot);
	const refs = learnRefs(i.job, i.situations, !isGuestKey(i.person));
	const slugs = (kind: 'guide' | 'course') =>
		JSON.stringify(refs.filter((r) => r.kind === kind).map((r) => r.slug));
	try {
		const [guides, courses] = await Promise.all([
			db
				.prepare(
					`SELECT slug, title FROM wiki_pages WHERE archived_at IS NULL AND unpublished = 0
					 AND slug IN (SELECT value FROM json_each(?))`
				)
				.bind(slugs('guide'))
				.all<{ slug: string; title: string }>(),
			db
				.prepare(
					`SELECT slug, published_title AS title FROM documents
					 WHERE kind = 'course' AND status = 'published' AND published_at IS NOT NULL
					 AND slug IN (SELECT value FROM json_each(?))`
				)
				.bind(slugs('course'))
				.all<{ slug: string; title: string }>()
		]);
		const titles = new Map<string, string>([
			...guides.results.map((g) => [`guide:${g.slug}`, g.title] as const),
			...courses.results.map((c) => [`course:${c.slug}`, c.title] as const)
		]);
		return {
			sheets,
			guides: refs.flatMap((r): LearnLink[] => {
				const title = r.title ?? titles.get(`${r.kind}:${r.slug}`);
				return title ? [{ title, note: r.note, href: learnHref(r) }] : [];
			})
		};
	} catch {
		return { sheets, guides: [] };
	}
}
