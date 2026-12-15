// Module 5, New since your last visit: at most five lines (news, a recap of your own, guides,
// courses, people new to the team, shoots and posts), each linking on. Nothing new is ONE quiet
// line, "All caught up", said once: when the last visit also had nothing it is not drawn. The
// loader has already cut every line at the visit mark (`data.since`) and applied the privacy
// rules (directory, hidden profiles, cleared pictures); this decides what shows and its words.
// Pure.
import { plural } from '#lib/format.js';
import type { HomeData, ModuleDef, NewItem } from './types.js';

export const NEW_SINCE_MAX = 5;

/** "Sam and Pat joined the team", from first names only. */
export function joinedWords(names: readonly string[]): string {
	const n = [...new Set(names)];
	if (n.length === 0) return '';
	if (n.length === 1) return `${n[0]} joined the team`;
	if (n.length === 2) return `${n[0]} and ${n[1]} joined the team`;
	return `${n[0]}, ${n[1]} and ${plural(n.length - 2, 'other')} joined the team`;
}

/** Every line this person could be told about, newest of each kind first, before the cap. */
export function newItems(d: HomeData, opts: { youth?: boolean } = {}): NewItem[] {
	const out: NewItem[] = [];
	const news = d.news.slice(0, 2);
	out.push(...news);
	if (!opts.youth) {
		if (d.recapNew) out.push(d.recapNew);
		if (d.guides.length)
			out.push(
				d.guides.length === 1
					? d.guides[0]
					: {
							kind: 'guide',
							sem: 'guides',
							text: `${plural(d.guides.length, 'guide')} added or updated`,
							href: '/wiki',
							at: d.guides[0].at
						}
			);
		if (d.courses.length)
			out.push(
				d.courses.length === 1
					? d.courses[0]
					: {
							kind: 'course',
							sem: 'courses',
							text: `${plural(d.courses.length, 'course')} added or updated`,
							href: '/my/learn/courses',
							at: d.courses[0].at
						}
			);
		const fresh = d.welcomed.filter((w) => w.at > d.since);
		if (fresh.length)
			out.push({
				kind: 'people',
				sem: 'directory',
				text: joinedWords(fresh.map((w) => w.name)),
				href: '/my/team/people',
				at: fresh[0].at
			});
		for (const s of d.shoots.filter((s) => s.createdAt > d.since).slice(0, 1))
			out.push({
				kind: 'shoot',
				sem: 'shoots',
				text: `New shoot: ${s.title}`,
				href: '/my/shoots',
				at: s.createdAt
			});
		const posted = d.posts.filter((p) => p.postedAt > d.since);
		if (posted.length)
			out.push({
				kind: 'post',
				sem: 'social',
				text: `${plural(posted.length, 'post')} went out`,
				href: '/my/social',
				at: posted[0].postedAt
			});
	}
	return out;
}

export const newSince: ModuleDef = {
	id: 'new-since',
	build({ data, person }) {
		if (data.live) return null;
		const youth = person.teams.length > 0 && person.teams.every((t) => t.team === 'youth');
		const items = newItems(data, { youth }).slice(0, NEW_SINCE_MAX);
		if (items.length) return { kind: 'new-since', items, caughtUp: false };
		// All caught up, once: a second quiet visit in a row draws nothing.
		return data.quietBefore ? null : { kind: 'new-since', items: [], caughtUp: true };
	}
};
