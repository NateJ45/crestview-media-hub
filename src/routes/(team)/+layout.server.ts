// The team area: anyone signed in from the rota (church staff off the rota: guides only). Not prerendered; never cached.
// `version` lets the layout's live connection notice a rota change it missed.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { landingFor } from '#lib/server/access.js';
import { requireCan, requireRole } from '#lib/server/guards.js';
import { getMeta } from '#lib/server/db.js';
import { can } from '#lib/capabilities.js';
import { formsInApp } from '#lib/server/forms.js';
import { loadRail } from '#lib/server/rail.js';
import { personKey } from '#lib/server/person-key.js';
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
				p.startsWith('/my/learn/c/'));
		// And their own notifications (only the kinds their capabilities allow).
		const notices = can(locals.roles, 'notices.read') && p.startsWith('/my/for-you');
		const open = p === '/welcome' || p === '/wiki' || p.startsWith('/wiki/') || learn || notices;
		if (!open) redirect(303, landingFor({ role: locals.role, roles: locals.roles }));
	}
	const who =
		locals.role === 'guest'
			? requireCan(locals, 'guides.read', url)
			: requireRole(locals, 'volunteer', url);
	depends('rota:data'); // ROTA_DEP in live.svelte.ts
	depends('hub:notices'); // the bell: re-read on focus, navigation and after an answer
	const meta = await getMeta(env.DB);
	// FORMS_IN_APP = "on": the in-app check-in, training and problem pages exist and the
	// Google Form links point at them instead (the Google Form stays as a quiet fallback).
	// The top rail (docs/DESIGN.md "Top rail"): read here so it is drawn with the page. Its
	// bell count is also the number beside For you in the sidebar and More.
	const rail = await loadRail(
		locals,
		env.DB,
		{ rota: who.rota, key: personKey(locals), roles: locals.roles },
		{ formsInApp: formsInApp(env) }
	);
	const forYou = rail.forYou;
	return { ...who, version: meta?.version ?? null, formsInApp: formsInApp(env), forYou, rail };
};
