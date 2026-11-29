// The team area: anyone signed in from the rota (church staff off the rota: guides only). Not prerendered; never cached.
// `version` lets the layout's live connection notice a rota change it missed.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { landingFor } from '#lib/server/access.js';
import { requireCan, requireRole } from '#lib/server/guards.js';
import { getMeta, todayIso } from '#lib/server/db.js';
import { can } from '#lib/capabilities.js';
import { forYouCount } from '#lib/server/for-you.js';
import { formsInApp } from '#lib/server/forms.js';
import { personKey } from '#lib/server/person-key.js';
import { loadFaces } from '#lib/server/profiles.js';
import { loadRail } from '#lib/server/rail.js';
import { loadXp, railSlice } from '#lib/server/xp.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

export const load: LayoutServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	// Church staff and editors off the rota (role 'guest') have no Sundays: they may read the
	// guides and see the welcome page; anything else sends them to their own landing page.
	if (locals.role === 'guest') {
		const p = url.pathname;
		// The worship team also reads the courses (their own group; the course pages check that).
		const learn =
			can(locals.roles, 'worship.enter') &&
			(p === '/my/learn' ||
				p === '/my/learn/courses' ||
				p === '/my/learn/churchfront' ||
				p === '/my/learn/progress' ||
				p === '/my/learn/xp' ||
				p.startsWith('/my/learn/c/'));
		const open = p === '/welcome' || p === '/wiki' || p.startsWith('/wiki/') || learn;
		if (!open) redirect(303, landingFor({ role: locals.role, roles: locals.roles }));
	}
	const who =
		locals.role === 'guest'
			? requireCan(locals, 'guides.read', url)
			: requireRole(locals, 'volunteer', url);
	depends('rota:data'); // ROTA_DEP in live.svelte.ts
	const meta = await getMeta(env.DB);
	// The "For you" count beside its sidebar and More item. On /my/for-you itself the page
	// moves the cursor, so the count there is 0.
	const forYou =
		who.rota && can(locals.roles, 'team.enter') && url.pathname !== '/my/for-you'
			? await forYouCount(env.DB, {
					rota: who.rota,
					roles: locals.roles,
					today: todayIso(),
					now: new Date().toISOString(),
					owner: locals
				}).catch(() => 0)
			: 0;
	// FORMS_IN_APP = "on": the in-app check-in, training and problem pages exist and the
	// Google Form links point at them instead (the Google Form stays as a quiet fallback).
	// The top rail (docs/DESIGN.md "Top rail"): read here so it is drawn with the page.
	const rail = await loadRail(locals, env.DB, { rota: who.rota, roles: locals.roles }, { forYou });
	// The game layer: the level and ring for the rail, and any level or badge not yet celebrated.
	// Own numbers only; a failure here never breaks the page.
	const xpRail = await loadXp(locals, env.DB, {
		person: personKey(locals),
		rota: locals.rota ?? null,
		roles: locals.roles,
		today: todayIso()
	})
		.then((p) => ({ ...railSlice(p), moment: p.moment }))
		.catch((e) => {
			console.error('[xp] layout load failed', (e as Error).message);
			return undefined;
		});
	// Chosen avatars, for the shared Avatar. Only for people who have the team directory.
	const faces = can(locals.roles, 'team.directory')
		? await loadFaces(env.DB).catch(() => ({}))
		: {};
	return {
		...who,
		xpRail,
		version: meta?.version ?? null,
		formsInApp: formsInApp(env),
		forYou,
		rail,
		faces
	};
};
