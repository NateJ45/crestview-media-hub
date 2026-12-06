// The team area: anyone signed in from the rota (church staff off the rota: guides only). Not prerendered; never cached.
// `version` lets the layout's live connection notice a rota change it missed.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { landingFor } from '#lib/server/access.js';
import { requireCan, requireRole } from '#lib/server/guards.js';
import { getMeta, todayIso } from '#lib/server/db.js';
import { can } from '#lib/capabilities.js';
import { formsInApp } from '#lib/server/forms.js';
import { teamFocusOnFor, youthAccountOn } from '#lib/server/hub-settings.js';
import { getShowEverything } from '#lib/server/nav-prefs.js';
import { getNavGroups } from '#lib/server/nav-groups.js';
import { getNavTeam } from '#lib/server/nav-team.js';
import { teamInputsFor } from '#lib/server/team-members.js';
import { creativeHasSundays, showEverythingFor, workspaceTeams } from '#lib/team-focus.js';
import { courseVisibleTo, liveCourses } from '#lib/server/courses.js';
import { personKey } from '#lib/server/person-key.js';
import { loadFaces } from '#lib/server/profiles.js';
import { loadRail } from '#lib/server/rail.js';
import { loadTourState } from '#lib/server/tours.js';
import { thanksFor } from '#lib/server/thanks.js';
import { firstRunFor } from '#lib/server/first-run.js';
import { nextLearningStep } from '#lib/server/my-dashboard.js';
import { sideCardFrom, type SideCard } from '#lib/side-card.js';
import { chatUnreadTotal, viewerOf } from '#lib/server/chat.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

/**
 * The inputs the frame's focus needs: is it on, this person's "Show everything" (stored choice,
 * else the role default) and, for Creative members, whether they have Sundays. Never throws.
 */
async function loadFocus(
	locals: App.Locals,
	rota: string | null | undefined
): Promise<{ on: boolean; showEverything: boolean; creativeSundays: boolean } | null> {
	// The switch and the person's own choice are read together (one round trip, not two).
	const [on, stored] = await Promise.all([
		teamFocusOnFor(env.DB),
		getShowEverything(env.DB, personKey(locals)).catch(() => null)
	]);
	if (!on) return null;
	try {
		const showEverything = showEverythingFor(locals.roles, stored);
		let creativeSundays = false;
		if (!showEverything && rota && locals.roles.includes('creative:member')) {
			const today = todayIso();
			const inputs = await teamInputsFor(env.DB, { rota, email: locals.user?.email ?? '' }, today);
			creativeSundays = creativeHasSundays({ rota, today, ...inputs });
		}
		return { on: true, showEverything, creativeSundays };
	} catch {
		return null;
	}
}

/**
 * Team workspaces (team-focus.ts): for someone who can switch between AV Team and Creative, the
 * stored choice and whether the Creative workspace has their Sundays. Read for nobody else.
 * Never throws.
 */
async function loadTeamSwitch(
	locals: App.Locals,
	rota: string | null | undefined
): Promise<{ navTeam: string | null; creativeSundays: boolean | undefined }> {
	if (workspaceTeams(locals.roles).length < 2) return { navTeam: null, creativeSundays: undefined };
	try {
		const today = todayIso();
		const [navTeam, creativeSundays] = await Promise.all([
			getNavTeam(env.DB, personKey(locals)),
			rota && locals.roles.includes('creative:member')
				? teamInputsFor(env.DB, { rota, email: locals.user?.email ?? '' }, today).then((inputs) =>
						creativeHasSundays({ rota, today, ...inputs })
					)
				: false
		]);
		return { navTeam, creativeSundays };
	} catch {
		return { navTeam: null, creativeSundays: false };
	}
}

/**
 * The sidebar foot's one card (side-card.ts): Get set up while it has steps, else the next step of
 * the person's job path. People with Sundays only; their own row only. Never throws.
 */
async function loadSideCard(locals: App.Locals): Promise<SideCard | null> {
	const rota = locals.rota;
	if (!rota || !can(locals.roles, 'team.enter')) return null;
	try {
		const firstRun = await firstRunFor(env.DB, rota);
		const feedOn = !!env.LINK_SECRET;
		const early = sideCardFrom(firstRun, feedOn, null);
		if (early) return early;
		return sideCardFrom(firstRun, feedOn, await nextLearningStep(env.DB, rota));
	} catch (e) {
		console.error('[side-card] load failed', (e as Error).message);
		return null;
	}
}

export const load: LayoutServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	// Church staff and editors off the rota (role 'guest') have no Sundays: they may read the
	// guides and see the welcome page; anything else sends them to their own landing page.
	if (locals.role === 'guest') {
		const p = url.pathname;
		// A youth creator or approver off the rota gets the social desk's two pages, the Academy
		// and For you, only while the youth switch is on (each page checks the capability and the
		// switch again).
		const youth = can(locals.roles, 'social.youth.make') && (await youthAccountOn(env.DB));
		// The worship team and the Creative team also read the courses (`academy.guest`), and a
		// teen their youth social ones: the course pages filter by team (courseVisibleTo).
		const learn =
			(can(locals.roles, 'academy.guest') || youth) &&
			(p === '/my/learn' ||
				p === '/my/learn/library' ||
				p === '/my/learn/courses' ||
				p === '/my/learn/churchfront' ||
				p === '/my/learn/progress' ||
				p === '/my/learn/xp' ||
				p === '/my/learn/terms' ||
				p.startsWith('/my/learn/c/'));
		// And their own notifications (only the kinds their capabilities allow).
		const notices = can(locals.roles, 'notices.read') && p.startsWith('/my/for-you');
		// The Creative leader off the rota also gets the shoot board (shoots.read; each page and
		// action checks it again).
		const shoots = can(locals.roles, 'shoots.read') && p === '/my/shoots';
		const brand = can(locals.roles, 'brand.read') && p === '/my/brand';
		const galleries =
			can(locals.roles, 'galleries.read') &&
			(p === '/my/galleries' || p.startsWith('/my/galleries/'));
		const social =
			(can(locals.roles, 'social.read') || youth) &&
			(p === '/my/social' || p.startsWith('/my/social/'));
		// A Worship leader off the Roster is a chat leader (2026-12-05): the chat pages open on chat.read
		// (each door checks the switch and the room again).
		const chat = can(locals.roles, 'chat.read') && (p === '/my/chat' || p.startsWith('/my/chat/'));
		const open =
			p === '/welcome' ||
			chat ||
			social ||
			p === '/wiki' ||
			p.startsWith('/wiki/') ||
			p === '/search' ||
			learn ||
			notices ||
			shoots ||
			brand ||
			galleries;
		if (!open) {
			const to = landingFor({ role: locals.role, roles: locals.roles });
			// No redirect loop: a landing page this person is not let into goes to /welcome.
			redirect(303, to.startsWith('/my/social') ? '/welcome' : to);
		}
	}
	// A youth-only guest has no guides: the frame lets them in on their youth capability (the
	// pages open to them are the ones gated above, so the switch is still what decides).
	const who =
		locals.role === 'guest'
			? can(locals.roles, 'guides.read')
				? requireCan(locals, 'guides.read', url)
				: can(locals.roles, 'academy.guest')
					? requireCan(locals, 'academy.guest', url)
					: can(locals.roles, 'social.youth.make') || url.pathname !== '/welcome'
						? requireCan(locals, 'social.youth.make', url)
						: requireRole(locals, 'guest', url) // the welcome page is open to anyone signed in
			: requireRole(locals, 'volunteer', url);
	depends('rota:data'); // ROTA_DEP in live.svelte.ts
	depends('hub:notices'); // the bell: re-read on focus, navigation and after an answer
	depends('live:data'); // the rail's clock follows a live run
	// Everything below is independent, so it is read together (docs/PERFORMANCE.md): the page
	// waits for the slowest read, not for the sum of them.
	const [
		meta,
		rail,
		newThanks,
		faces,
		hasCourses,
		focus,
		youthOn,
		tours,
		sideCard,
		chatUnread,
		navGroups,
		teamSwitch
	] = await Promise.all([
		getMeta(env.DB),
		// The top rail (docs/DESIGN.md "Top rail"): read here so it is drawn with the page. Its
		// bell count is also the number beside For you in the sidebar and More.
		// FORMS_IN_APP = "on": the in-app check-in, training and problem pages exist and the
		// Google Form links point at them instead (the Google Form stays as a quiet fallback).
		loadRail(
			locals,
			env.DB,
			{ rota: who.rota, key: personKey(locals), roles: locals.roles },
			{ formsInApp: formsInApp(env) }
		),
		// Thanks not yet shown, for the one gentle moment. The person's own only.
		can(locals.roles, 'thanks.receive') && locals.rota
			? thanksFor(env.DB, locals.rota, 10)
					.then((t) => t.filter((x) => !x.seenAt))
					.catch(() => [])
			: [],
		// Chosen avatars, for the shared Avatar. Only for people who have the team directory.
		can(locals.roles, 'team.directory')
			? loadFaces(env.DB).catch(() => ({}))
			: ({} as Awaited<ReturnType<typeof loadFaces>>),
		// Is there a course this person can open? The Academy hides its Courses tab until there is.
		liveCourses(env.DB)
			.then((all) => all.some((c) => courseVisibleTo(locals.roles, c)))
			.catch(() => true),
		// Team focus (docs/TEAMS-PLAN.md step 3): only read while the hub setting is on. `focus` is
		// null when it is off, and the frame is exactly as before.
		loadFocus(locals, who.rota),
		youthAccountOn(env.DB),
		loadTourState(env.DB, personKey(locals)),
		loadSideCard(locals),
		// Team chat (docs/REFERENCE.md "Team chat"): null while the switch is off or chat is not open to them,
		// so the Chat item is not drawn. Else the neutral unread count.
		can(locals.roles, 'chat.read') ? chatUnreadTotal(env.DB, viewerOf(locals)) : null,
		// Which Team groups the person folded or opened by hand (docs/REFERENCE.md "Frame"); {} until they do.
		getNavGroups(env.DB, personKey(locals)),
		loadTeamSwitch(locals, who.rota)
	]);
	return {
		...who,
		// A guardian and their linked children (docs/GUARDIANS-PLAN.md): the child being looked at
		// (the rota name the page is already showing), the switcher's list, and whether there is
		// a hub of their own to go back to.
		acting: locals.actor ? who.rota : null,
		linkedChildren: locals.children ?? [],
		guardianOnly: !!locals.guardianOnly,
		focus,
		youthOn,
		chatOn: chatUnread !== null,
		chatUnread: chatUnread ?? 0,
		navGroups,
		...teamSwitch,
		hasCourses,
		// The game layer's ring and moment are NOT read here (about 15 reads on every page): the
		// frame fetches them after the page is drawn (`xpRailStore`, GET /my/learn/xp).
		xpLazy: true as const,
		newThanks,
		version: meta?.version ?? null,
		formsInApp: formsInApp(env),
		forYou: rail.forYou,
		rail,
		tours,
		sideCard,
		faces
	};
};
