// Reads for the quiet cards on home (`src/lib/home/home-cards.ts`). Only readers that already
// exist, started together in one `Promise.all`; a failed read just leaves its card out, and home
// still draws. No write, no new capability: each read is the person's own or a list they could
// already open (their next path step, learning given to them, their own to-dos).
import { can, type AnyRole } from '#lib/capabilities.js';
import { homeCards, homeStart, type HomeCard, type HomeStart } from '#lib/home/home-cards.js';
import { assignedFor } from '#lib/server/learning-assign.js';
import { learningPaths, nextStepFrom, type AheadJob } from '#lib/server/my-dashboard.js';
import { listTodos } from '#lib/server/todos.js';
import { todoViews } from '#lib/todos.js';

export interface HomeCardsCtx {
	rota: string;
	/** `personKey(locals)`: a to-do and a learning assignment are keyed by it. */
	key: string;
	roles: readonly AnyRole[];
	today: string;
	/** The page's own team news read (`newsCard`), shared so it is read once. */
	news: Promise<{
		items: { slug: string; title: string; by: string; publishedAt: string; unread: boolean }[];
	} | null>;
	/** The jobs on their next dates, from the page's own read of them (`aheadFrom`). */
	ahead: Promise<AheadJob[]>;
}

/** The cards, and the one "Start here" line for the date of a job they are still learning. */
export async function loadHomeCards(
	db: D1Database,
	c: HomeCardsCtx
): Promise<{ cards: HomeCard[]; start: HomeStart | null }> {
	const ahead = c.ahead.catch(() => []);
	const [step, assigned, todos, news] = await Promise.all([
		learningPaths(db, c.rota)
			.then(async (paths) => nextStepFrom(paths, undefined, await ahead))
			.catch(() => null),
		assignedFor(db, c.key, c.today).catch(() => []),
		can(c.roles, 'todos.read') ? listTodos(db).catch(() => []) : Promise.resolve([]),
		c.news
	]);
	const links: { label: string; href: string }[] = [];
	if (can(c.roles, 'guides.read')) links.push({ label: 'Guides', href: '/wiki' });
	if (can(c.roles, 'gear.read')) links.push({ label: 'Gear and kit', href: '/my/gear' });
	if (can(c.roles, 'gear.read') || can(c.roles, 'shoots.read'))
		links.push({ label: "Something's wrong?", href: '/my/help' });
	const cards = homeCards({
		step,
		assigned: assigned
			.filter((a) => a.state !== 'done')
			.map((a) => ({
				title: a.title,
				detail: a.detail,
				dueWords: a.dueWords,
				href: a.href,
				due: a.due
			})),
		// The newest one they have not opened; nothing once it is read.
		news: news?.items.find((n) => n.unread) ?? null,
		todos: todoViews(todos, c.key, c.today).mine,
		links,
		today: c.today
	});
	return { cards, start: homeStart(step) };
}
