// Who is on for one service day, read-only, from an email link.
import { env } from 'cloudflare:workers';
import { openGo } from '#lib/server/go-pages.js';
import { loadThisSunday } from '#lib/server/team-sundays.js';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params, locals }) => {
	const o = await openGo({ env, rota: locals.rota }, 'sunday', params.token);
	if (o.state === 'expired') return { state: 'expired' as const, viewer: o.viewer };
	if (o.state === 'gone') return { state: 'gone' as const, viewer: o.viewer, words: o.words };
	// loadThisSunday takes the first service day on or after its "today": the row's own date.
	const team = await loadThisSunday(env.DB, o.p.person, o.service.date);
	return { state: 'ok' as const, viewer: o.viewer, name: o.p.person, team };
};
