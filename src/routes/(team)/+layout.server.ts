// The team area: anyone signed in from the rota (church staff off the rota: guides only). Not prerendered; never cached.
// `version` lets the layout's live connection notice a rota change it missed.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { landingFor } from '#lib/server/access.js';
import { requireCan, requireRole } from '#lib/server/guards.js';
import { getMeta } from '#lib/server/db.js';
import { can } from '#lib/capabilities.js';
import { formsInApp } from '#lib/server/forms.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import { courseVisibleTo, liveCourses } from '#lib/server/courses.js';
import { personKey } from '#lib/server/person-key.js';
import { loadFaces } from '#lib/server/profiles.js';
import { loadRail, railSundayFor } from '#lib/server/rail.js';
import { loadTourState } from '#lib/server/tours.js';
import { thanksFor } from '#lib/server/thanks.js';
import { loadFrameNav } from '#lib/server/frame-nav.js';
import { streamedLater } from '#lib/server/stream.js';
import type { RailData } from '#lib/top-rail.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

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
		// The worship team (off the Roster) reads the team directory (2026-12-09).
		const directory = can(locals.roles, 'team.directory') && p === '/my/team';
		const open =
			p === '/welcome' ||
			directory ||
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
	// The frame load (docs/PERFORMANCE.md "The frame load, 2026-12-10"). Awaited: only what draws
	// the frame itself (who, the navigation, the Courses tab, tours). Streamed (`streamedLater`,
	// started once the response is built so they never hold up the page's own reads): the rail
	// (chip, bell, Needs you, live clock), thanks, faces, chat unread and the sidebar card. The
	// frame draws each in place when it arrives (`frameValue`, frame-stream.svelte.ts).
	// FORMS_IN_APP = "on": the in-app check-in, training and problem pages exist and the report
	// links point at them.
	const viewer = { rota: who.rota, key: personKey(locals), roles: locals.roles };
	// The chip's Sunday is awaited below (it decides whether the chip is drawn); the rest streams.
	const railSunday = railSundayFor(env.DB, viewer);
	const rail = streamedLater<RailData>(
		() => loadRail(locals, env.DB, viewer, { formsInApp: formsInApp(env), sunday: railSunday }),
		{ hasSundays: false, sunday: null, forYou: 0, needs: null, live: null }
	);
	// Thanks not yet shown, for the one gentle moment. The person's own only.
	const newThanks =
		can(locals.roles, 'thanks.receive') && locals.rota
			? streamedLater(
					() => thanksFor(env.DB, locals.rota!, 10).then((t) => t.filter((x) => !x.seenAt)),
					[] as Awaited<ReturnType<typeof thanksFor>>
				)
			: ([] as Awaited<ReturnType<typeof thanksFor>>);
	// Chosen avatars, for the shared Avatar. Only for people who have the team directory.
	const faces = can(locals.roles, 'team.directory')
		? streamedLater(() => loadFaces(env.DB), {} as Awaited<ReturnType<typeof loadFaces>>)
		: ({} as Awaited<ReturnType<typeof loadFaces>>);
	const [meta, sunday, hasCourses, tours, frameNav] = await Promise.all([
		getMeta(env.DB),
		railSunday,
		// Is there a course this person can open? The Academy hides its Courses tab until there is.
		liveCourses(env.DB)
			.then((all) => all.some((c) => courseVisibleTo(locals.roles, c)))
			.catch(() => true),
		loadTourState(env.DB, personKey(locals)),
		// The frame's navigation (frame-nav.ts): team focus, the team switch, folded groups, chat's
		// unread count and the sidebar card. Shared with the leaders' layout (lead-nav.ts).
		loadFrameNav(locals, who.rota)
	]);
	return {
		...who,
		// A guardian and their linked children (docs/GUARDIANS-PLAN.md): the child being looked at
		// (the rota name the page is already showing), the switcher's list, and whether there is
		// a hub of their own to go back to.
		acting: locals.actor ? who.rota : null,
		linkedChildren: locals.children ?? [],
		guardianOnly: !!locals.guardianOnly,
		...frameNav,
		hasCourses,
		// The game layer's ring and moment are NOT read here (about 15 reads on every page): the
		// frame fetches them after the page is drawn (`xpRailStore`, GET /my/learn/xp).
		xpLazy: true as const,
		newThanks,
		version: meta?.version ?? null,
		formsInApp: formsInApp(env),
		/** Streamed: the bell's number, also beside For you in the sidebar and More. */
		forYou: rail.then((r) => r.forYou),
		rail,
		/** The rail's next-Sunday chip, drawn with the frame (the rest of `rail` streams). */
		railSunday: sunday,
		tours,
		faces
	};
};
