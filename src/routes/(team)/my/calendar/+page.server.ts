// Your calendar feed: the subscribe and copy buttons, how to add it in each app, and "Reset
// the link" (a new salt in calendar_feeds: every older link stops working). The person is
// always the signed-in one (locals.rota), never a form field.
import { env } from 'cloudflare:workers';
import { feedLinks, resetSalt } from '#lib/server/calendar-feed.js';
import { audit } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { loadMySundays } from '#lib/server/team-sundays.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'team.enter', url);
	// Without a feed, the one-off file for the next Sunday is the way: the empty state links to it.
	// With a feed, the page previews the reader's own next Sunday the way a calendar lists it.
	const [links, mine] = await Promise.all([
		feedLinks(env, env.DB, rota, url),
		loadMySundays(env.DB, rota, todayIso())
	]);
	const next = mine.next;
	return {
		links,
		nextId: links ? null : (next?.id ?? null),
		next: next
			? { date: next.date, special: next.special, note: next.note, jobs: next.jobs }
			: null
	};
};

export const actions: Actions = {
	reset: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		await resetSalt(env.DB, rota);
		await audit(env.DB, rota, 'resetCalendarFeed', {});
		return { reset: true };
	}
};
