// "I can't make it" from an email link. It never acts on a GET (a scanner would free the
// person's job): the page shows the Sunday and a button, and only the POST calls cantMakeIt.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { audit, getMeta, listChecklists } from '#lib/server/db.js';
import { linksFor } from '#lib/server/go-links.js';
import { openGo } from '#lib/server/go-pages.js';
import { cantMakeIt } from '#lib/server/team-actions.js';
import { teamDeps } from '#lib/server/team-env.js';
import { toCard } from '#lib/server/team-sundays.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params, locals, url }) => {
	const now = Date.now();
	const o = await openGo({ env, rota: locals.rota, now }, 'cant', params.token);
	if (o.state === 'expired') return { state: 'expired' as const, viewer: o.viewer };
	if (o.state === 'gone') return { state: 'gone' as const, viewer: o.viewer, words: o.words };
	const [meta, lists, back] = await Promise.all([
		getMeta(env.DB),
		listChecklists(env.DB),
		linksFor(env, o.p.person, o.p.service, ['confirm'], now, url)
	]);
	return {
		state: 'ok' as const,
		viewer: o.viewer,
		name: o.p.person,
		card: toCard(o.service, o.p.person, meta?.setup ?? null, lists, o.today),
		coordinators: meta?.setup?.coordinators ?? '',
		backHref: back.confirm ?? null
	};
};

export const actions: Actions = {
	default: async ({ params, locals, request }) => {
		const o = await openGo({ env, rota: locals.rota }, 'cant', params.token);
		if (o.state === 'expired') return fail(403, { message: 'This link has run out.' });
		if (o.state === 'gone')
			return fail(409, { message: 'That Sunday has changed.', current: o.words });
		const note = String((await request.formData()).get('note') ?? '');
		const r = await cantMakeIt(teamDeps(), o.p.person, o.p.service, note, o.today);
		await audit(env.DB, o.p.person, 'go:cant', { id: o.p.service, ok: r.ok });
		if (!r.ok) return fail(409, { message: r.message, current: r.current ?? null, note });
		return { sent: true };
	}
};
