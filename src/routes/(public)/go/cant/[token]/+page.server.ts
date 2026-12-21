// "I can't make it" from an email link. It never acts on a GET (a scanner would free the
// person's job): the page shows the Sunday and a button, and only the POST calls cantMakeIt.
// It lists who could cover, the same list as My Sundays (names only); a name picked is kept only if
// it is on that list, and for an AV job they are asked (suggested-asks.ts).
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { saidSo } from '#lib/cant-words.js';
import { audit, getMeta, listChecklists } from '#lib/server/db.js';
import { linksFor } from '#lib/server/go-links.js';
import { openGo } from '#lib/server/go-pages.js';
import { readForm, UNREADABLE_POST } from '#lib/server/read-form.js';
import { cleanSuggestions, coverForPerson } from '#lib/server/requests.js';
import { avPickNote, type AskEnv } from '#lib/server/suggested-asks.js';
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
	const [meta, lists, back, cover] = await Promise.all([
		getMeta(env.DB),
		listChecklists(env.DB),
		linksFor(env, o.p.person, o.p.service, ['confirm'], now, url),
		coverForPerson(env.DB, o.p.person, o.today)
	]);
	return {
		state: 'ok' as const,
		viewer: o.viewer,
		name: o.p.person,
		card: toCard(o.service, o.p.person, meta?.setup ?? null, lists, o.today),
		coordinators: meta?.setup?.coordinators ?? '',
		cover: cover[o.p.service] ?? {},
		backHref: back.confirm ?? null
	};
};

export const actions: Actions = {
	default: async ({ params, locals, request }) => {
		const o = await openGo({ env, rota: locals.rota }, 'cant', params.token);
		if (o.state === 'expired') return fail(403, { message: 'This link has run out.' });
		if (o.state === 'gone')
			return fail(409, { message: 'That Sunday has changed.', current: o.words });
		const f = await readForm(request);
		if (!f) return fail(400, { message: UNREADABLE_POST });
		const note = String(f.get('note') ?? '');
		const cover = (await coverForPerson(env.DB, o.p.person, o.today))[o.p.service] ?? {};
		const suggested = cleanSuggestions(f, cover);
		const r = await cantMakeIt(
			teamDeps(),
			o.p.person,
			o.p.service,
			note,
			o.today,
			suggested,
			null,
			saidSo(f)
		);
		await audit(env.DB, o.p.person, 'go:cant', { id: o.p.service, ok: r.ok });
		if (!r.ok) return fail(409, { message: r.message, current: r.current ?? null, note });
		const asked = await avPickNote(env.DB, env as unknown as AskEnv, o.p.service, f, suggested);
		return { sent: true, suggested: Object.values(suggested).length > 0, asked };
	}
};
