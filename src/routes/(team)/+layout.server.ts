// The team area: anyone signed in from the rota (church staff off the rota: guides only). Not prerendered; never cached.
// `version` lets the layout's live connection notice a rota change it missed.
import { env } from 'cloudflare:workers';
import { waitingChildren } from '#lib/server/child-ready.js';
import { redirect } from '@sveltejs/kit';
import { landingFor } from '#lib/server/access.js';
import { guestMayOpen, shutTo } from '#lib/server/guest-pages.js';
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
	// People off the rota (role 'guest': the Creative and Worship teams added on Roles, church staff,
	// editors, the pastor) have no Sundays: they get the pages `guestMayOpen` lists (each page still
	// checks its own capability). Anything else sends them to their own landing page with one line
	// saying why (`?shut=`, drawn by the root layout), never a silent bounce.
	if (locals.role === 'guest') {
		const youthOn = can(locals.roles, 'social.youth.make') && (await youthAccountOn(env.DB));
		if (!guestMayOpen(url.pathname, locals.roles, youthOn)) {
			const to = landingFor({ role: locals.role, roles: locals.roles });
			// No redirect loop: a landing page this person is not let into goes to /welcome (a teen's
			// youth desk while the switch is off). A Creative leader's social desk is open to them, so
			// they land there, never on /welcome (flow audit 2026-12-11, Creative 5).
			const landing = to.split('?')[0];
			redirect(
				303,
				landing.startsWith('/my') && !guestMayOpen(landing, locals.roles, youthOn)
					? '/welcome'
					: // `/my` is everyone's door after sign-in, not a page they picked: no reason line.
						url.pathname === '/my' || to === '/welcome'
						? to
						: shutTo(to)
			);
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
	const [meta, sunday, hasCourses, tours, frameNav, linkedWaiting] = await Promise.all([
		getMeta(env.DB),
		railSunday,
		// Is there a course this person can open? The Academy hides its Courses tab until there is.
		liveCourses(env.DB)
			.then((all) => all.some((c) => courseVisibleTo(locals.roles, c)))
			.catch(() => true),
		loadTourState(env.DB, personKey(locals)),
		// The frame's navigation (frame-nav.ts): team focus, the team switch, folded groups, chat's
		// unread count and the sidebar card. Shared with the leaders' layout (lead-nav.ts).
		loadFrameNav(locals, who.rota),
		// A linked child on no rota yet has no hub: the switch greys them (child-ready.ts).
		waitingChildren(env.DB, locals.children ?? [], env.ADMIN_EMAILS)
	]);
	return {
		...who,
		// A guardian and their linked children (docs/GUARDIANS-PLAN.md): the child being looked at
		// (the rota name the page is already showing), the switcher's list, and whether there is
		// a hub of their own to go back to.
		acting: locals.actor ? who.rota : null,
		linkedChildren: locals.children ?? [],
		linkedWaiting,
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
