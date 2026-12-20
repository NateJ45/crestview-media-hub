// What someone off the rota (base role `guest`: the Creative and Worship teams added on Roles,
// church staff, editors, the pastor) may open in the team area, and why not when they may not.
// The team layout asks `guestMayOpen` before anything else; every page still checks its own
// capability (and its switch) itself, so this list only ever lets a page decide, never decides for it.
// docs/REFERENCE.md "Accounts" ("People off the rota"); flow audit 2026-12-11, package 1.
import { can, type AnyRole } from '#lib/capabilities.js';
import { hasPlacesHome } from '#lib/landing.js';
import { hasTools } from '#lib/main-nav.js';

const academyPage = (p: string) =>
	p === '/my/learn' ||
	p === '/my/learn/library' ||
	p === '/my/learn/courses' ||
	p === '/my/learn/churchfront' ||
	p === '/my/learn/progress' ||
	p === '/my/learn/xp' ||
	p === '/my/learn/terms' ||
	p.startsWith('/my/learn/c/');

const under = (p: string, base: string) => p === base || p.startsWith(`${base}/`);

/**
 * May this person off the rota open `p` in the team area? `youthOn` is the youth account switch
 * (a youth creator or approver gets their pages only while it is on).
 */
export function guestMayOpen(p: string, roles: readonly AnyRole[], youthOn: boolean): boolean {
	const may = (c: Parameters<typeof can>[1]) => can(roles, c);
	const youth = may('social.youth.make') && youthOn;
	return (
		// Open to anyone signed in: the welcome page, the guides (they check guides.read), search,
		// and their own settings (text size and theme must always work; the page hides what only a
		// Roster person has).
		p === '/welcome' ||
		under(p, '/wiki') ||
		p === '/search' ||
		p === '/my/settings' ||
		// Home, for a member of a team added in the hub: their dates on it and nothing else.
		(p === '/my' && hasPlacesHome(roles)) ||
		// The Academy for the worship and Creative teams (and a teen while the switch is on).
		((may('academy.guest') || youth) && academyPage(p)) ||
		// Team training for a pastor, who reads it (it was the leaders' /admin/training until 2026-12-19).
		(may('rota.read') && p === '/my/learn/team') ||
		// Their own notifications (only the kinds their capabilities allow).
		(may('notices.read') && under(p, '/my/for-you')) ||
		// The service page and Many weeks: every team's page for a date (docs/REFERENCE.md "Service page").
		(may('service.read') && under(p, '/my/schedule')) ||
		(may('shoots.read') && p === '/my/shoots') ||
		// Events: a worship or Creative lead off the rota has no `events.read` but `events.manage`, and
		// the leaders' desk is on this page now (it was /admin/events). The page itself still shows them
		// the desk and nothing of the team's lists. A pastor reads the events here: the Creative ones
		// were on that desk's old Schedule page, which forwards since 2026-12-19.
		((may('events.manage') || may('events.view.all')) && p === '/my/events') ||
		(may('brand.read') && p === '/my/brand') ||
		(may('galleries.read') && under(p, '/my/galleries')) ||
		((may('social.read') || youth) && under(p, '/my/social')) ||
		// The shared team pages that are not AV kit (package 1): chat, news, requests, the series,
		// own numbers, the directory and their own profile (the directory's profile only).
		(may('chat.read') && under(p, '/my/chat')) ||
		(may('team.directory') && (p === '/my/team/people' || p === '/my/details')) ||
		// Tools and settings: a person's teams as rows, each left out unless they may open it.
		(hasTools(roles) && p === '/my/tools') ||
		(may('news.read') && under(p, '/my/news')) ||
		(may('requests.send') && p === '/my/requests') ||
		(may('todos.read') && p === '/my/todos') ||
		(may('prep.read') && p === '/my/series') ||
		(may('insights.read') && p === '/my/insights')
	);
	// Many weeks, with its Edit switch where every leader plans Sundays, is under `/my/schedule`
	// (service.read); a Creative leader off the rota plans theirs there (flow audit 2026-12-11).
}

export { shutTo } from '#lib/shut.js';
