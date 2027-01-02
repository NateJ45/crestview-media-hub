// "I'll be there" from an email link, no sign-in. A person opening the link in a browser
// records the yes at once; a scanner, previewer or prefetch only gets the page with a big
// "Yes, I'll be there" button (go-links.ts isAutomatic), so nothing is recorded by a robot.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { audit, getMeta, listChecklists } from '#lib/server/db.js';
import { confirm, confirmationsFor, isConfirmed, unconfirm } from '#lib/server/confirmations.js';
import { isAutomatic, linksFor } from '#lib/server/go-links.js';
import { openGo } from '#lib/server/go-pages.js';
import { loadThisSunday, toCard } from '#lib/server/team-sundays.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params, locals, request, url }) => {
	const now = Date.now();
	const o = await openGo({ env, rota: locals.rota, now }, 'confirm', params.token);
	if (o.state === 'expired') return { state: 'expired' as const, viewer: o.viewer };
	if (o.state === 'gone') return { state: 'gone' as const, viewer: o.viewer, words: o.words };
	const { p, service, today } = o;

	let confirmed = isConfirmed(
		service,
		p.person,
		(await confirmationsFor(env.DB, [p.service])).find((c) => c.person === p.person)
	);
	let refused: string | null = null;
	// Only a GET from something that looks like a person records the yes.
	if (!confirmed && !isAutomatic(request.method, request.headers).automatic) {
		const r = await confirm(env.DB, p.person, p.service, today, 'link');
		if (r.ok) {
			confirmed = true;
			await audit(env.DB, p.person, 'go:confirm', { id: p.service });
		} else refused = r.message;
	}

	const [meta, lists] = await Promise.all([getMeta(env.DB), listChecklists(env.DB)]);
	const links = await linksFor(env, p.person, p.service, ['checklist', 'sunday'], now, url);
	// Said yes: who else is on for the same service. The same names as behind "See who's on", which
	// this page links to, so nobody is told more than they already could see.
	let beside: string[] = [];
	if (confirmed && links.sunday) {
		const day = await loadThisSunday(env.DB, p.person, service.date, { exact: true });
		const mine = day.rows
			.filter((r) => r.id === p.service)
			.flatMap((r) => r.groups.filter((g) => g.members.some((m) => m.you)));
		const names = mine.flatMap((g) => g.members.filter((m) => !m.you && !m.needed));
		beside = [...new Set(names.map((m) => m.name))];
	}
	return {
		state: 'ok' as const,
		viewer: o.viewer,
		name: p.person,
		card: toCard(service, p.person, meta?.setup ?? null, lists, today, confirmed),
		confirmed,
		refused,
		beside,
		links: { checklist: links.checklist ?? null, sunday: links.sunday ?? null }
	};
};

export const actions: Actions = {
	/** The big button, for a scanner-safe first view or after "Change answer". */
	confirm: async ({ params, locals }) => {
		const o = await openGo({ env, rota: locals.rota }, 'confirm', params.token);
		if (o.state !== 'ok') return fail(403, { message: 'This link has run out.' });
		const r = await confirm(env.DB, o.p.person, o.p.service, o.today, 'link');
		if (!r.ok) return fail(409, { message: r.message });
		await audit(env.DB, o.p.person, 'go:confirm', { id: o.p.service });
		return { done: true };
	},
	unconfirm: async ({ params, locals }) => {
		const o = await openGo({ env, rota: locals.rota }, 'confirm', params.token);
		if (o.state !== 'ok') return fail(403, { message: 'This link has run out.' });
		await unconfirm(env.DB, o.p.person, o.p.service);
		await audit(env.DB, o.p.person, 'go:unconfirm', { id: o.p.service });
		return { undone: true };
	}
};
