// The quiet cards under the dates on home (owner, 2026-12-15, after the calmer hub step 2: "could
// home have cards about anything else that's good for volunteers?"). At most four, each one thing
// with one link, each drawn only when it has something real to say. Pure: the loader reads what
// already exists (`server/home-cards.ts`) and this picks and words it (spec `home-cards.spec.ts`).
// No badges, levels or moments (they stay on Learn), nothing about another person.

import type { TrainingJob } from '#lib/admin-info.js';
import { learnWords } from '#lib/training-paths.js';

export interface HomeCard {
	id: 'learn' | 'news' | 'week' | 'links';
	/** The small grey caps label. */
	label: string;
	/** One line, the thing itself (empty on the plain-links card). */
	title: string;
	/** The grey line under it. */
	meta: string;
	/** The one link and its word. */
	href: string;
	action: string;
	/** "This week" holds up to two lines, each its own link. */
	lines?: { text: string; meta: string; href: string }[];
	/** Quick links: plain rows. */
	links?: { label: string; href: string }[];
}

/** The next step of a job path, as `nextLearningStep` gives it. */
export interface HomeStep {
	title: string;
	label: string;
	job: TrainingJob;
	done: number;
	total: number;
	/** The day they are on this job before they are trained on it ('' when that is not why). */
	on?: string;
}

/** "Start here: learn ProPresenter, 1 of 5 done": one line on the card of the date it is for. */
export interface HomeStart {
	date: string;
	href: string;
	text: string;
}

const pathHref = (job: string) => `/my/learn/paths?job=${encodeURIComponent(job)}`;

/** Where somebody down for a job they are still learning starts, or null. */
export function homeStart(s: HomeStep | null): HomeStart | null {
	if (!s?.on) return null;
	return {
		date: s.on,
		href: pathHref(s.job),
		text: `${learnWords(s.job)}${s.done ? `, ${s.done} of ${s.total} done` : ` in ${s.total} steps`}`
	};
}

export interface HomeCardsInput {
	/** The next step of a job path the person is on (`nextLearningStep`), or null. */
	step: HomeStep | null;
	/** Learning a leader gave them, open ones only, in the order the loader read them. */
	assigned: { title: string; detail: string; dueWords: string; href: string; due: string }[];
	/** The newest unread team news (null when everything is read or there is none). */
	news: { slug: string; title: string; by: string; publishedAt: string } | null;
	/** Their own open to-dos, soonest first. */
	todos: { id: string; title: string; due: string | null }[];
	/** Plain rows for the links card, already cut to what the person may open. */
	links: { label: string; href: string }[];
	today: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "3 Dec" from a date or a timestamp. */
export function shortDay(iso: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
	if (!m) return '';
	return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}`;
}

/** "Due 20 Dec", "Due today", "Overdue" or "". */
export function dueWords(due: string | null, today: string): string {
	if (!due) return '';
	if (due < today) return 'Overdue';
	if (due === today) return 'Due today';
	return `Due ${shortDay(due)}`;
}

/** The cards to draw, in order. Quick links only when the other three leave the area thin. */
export function homeCards(i: HomeCardsInput): HomeCard[] {
	const out: HomeCard[] = [];

	// Keep learning: assigned learning that is due takes the card, else the next step of their path.
	// Soonest due first; one with no date goes after every dated one ('' would sort before them).
	const due = [...i.assigned].sort(
		(a, b) => Number(!a.due) - Number(!b.due) || a.due.localeCompare(b.due)
	)[0];
	if (due) {
		out.push({
			id: 'learn',
			label: 'Keep learning',
			title: due.title,
			meta: [due.detail, due.dueWords].filter(Boolean).join(', ') || 'Given to you by a leader',
			href: due.href,
			action: 'Continue'
		});
	} else if (i.step) {
		out.push({
			id: 'learn',
			label: i.step.on ? 'Start here' : 'Keep learning',
			title: i.step.title,
			meta: `Next in your ${i.step.label} path${i.step.total ? `, ${i.step.done} of ${i.step.total}` : ''}`,
			href: pathHref(i.step.job),
			action: i.step.on && !i.step.done ? 'Start' : 'Continue'
		});
	}

	if (i.news) {
		out.push({
			id: 'news',
			label: 'Team news',
			title: i.news.title,
			meta: [i.news.by, shortDay(i.news.publishedAt)].filter(Boolean).join(', '),
			href: `/my/news/${encodeURIComponent(i.news.slug)}`,
			action: 'Read'
		});
	}

	const mine = i.todos.slice(0, 2);
	if (mine.length) {
		out.push({
			id: 'week',
			label: 'This week on the team',
			title: '',
			meta: '',
			href: '/my/todos',
			action: 'All to-dos',
			lines: mine.map((t) => ({
				text: t.title,
				meta: dueWords(t.due, i.today) || 'To-do for you',
				href: '/my/todos'
			}))
		});
	}

	if (out.length < 3 && i.links.length) {
		out.push({
			id: 'links',
			label: 'Quick links',
			title: '',
			meta: '',
			href: i.links[0].href,
			action: '',
			links: i.links.slice(0, 4)
		});
	}
	return out;
}

export interface WorshipCardsInput {
	/** The newest unread worship post (null when all read or none). */
	news: { slug: string; title: string; by: string; publishedAt: string } | null;
	/** The band and booth course, when there is one. */
	course: { slug: string; title: string; lessons: number } | null;
	/** This week's playlists (external links) and whether the order or documents are ready. */
	playlists: { label: string; url: string }[];
	orderHref: string;
	/** "Songs, order and files are ready" is only said when the order has something in it. */
	hasOrder: boolean;
	/** Plain rows for the links card, already cut to what the person may open. */
	links: { label: string; href: string }[];
}

/**
 * The quiet cards on the worship home (`/worship-team`), the same four kinds as `homeCards` and the
 * same rules: one thing and one link each, only with something real to say, links only when the
 * others leave it thin. Worship news is the worship team's own; "This week" is the order and the
 * playlists; learning is the band and booth course.
 */
export function worshipCards(i: WorshipCardsInput): HomeCard[] {
	const out: HomeCard[] = [];
	if (i.course) {
		out.push({
			id: 'learn',
			label: 'Keep learning',
			title: i.course.title,
			meta: `${i.course.lessons} ${i.course.lessons === 1 ? 'lesson' : 'lessons'}, with a short quiz`,
			href: `/my/learn/c/${encodeURIComponent(i.course.slug)}`,
			action: 'Continue'
		});
	}
	if (i.news) {
		out.push({
			id: 'news',
			label: 'Worship news',
			title: i.news.title,
			meta: [i.news.by, shortDay(i.news.publishedAt)].filter(Boolean).join(', '),
			href: `/worship-team/news#${i.news.slug}`,
			action: 'Read'
		});
	}
	const lines = [
		...(i.hasOrder
			? [{ text: "This Sunday's order", meta: 'Songs, order and files', href: i.orderHref }]
			: []),
		...i.playlists.map((p) => ({ text: `${p.label} playlist`, meta: 'On Spotify', href: p.url }))
	].slice(0, 2);
	if (lines.length) {
		out.push({
			id: 'week',
			label: 'This week on the team',
			title: '',
			meta: '',
			href: lines[0].href,
			action: '',
			lines
		});
	}
	if (out.length < 3 && i.links.length) {
		out.push({
			id: 'links',
			label: 'Quick links',
			title: '',
			meta: '',
			href: i.links[0].href,
			action: '',
			links: i.links.slice(0, 4)
		});
	}
	return out;
}
