// One item: what it is, its guides, its open faults, and "Report a fault". The person on a
// report is always `locals.rota`. A fault goes to the hub's list only: nothing to the Sheet,
// no email.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { libraryForGear, seesPrivate } from '#lib/server/library.js';
import { openFaultsFor, reportFault } from '#lib/server/faults.js';
import { queuePush } from '#lib/server/push-run.js';
import { getGear } from '#lib/server/gear.js';
import { loadPanicDeck } from '#lib/server/panic-cards.js';
import { listPages } from '#lib/server/wiki.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.read', url);
	const item = await getGear(env.DB, params.id);
	if (!item) error(404, 'That item is not on the list any more. Ask a coordinator.');
	const [faults, pages, deck] = await Promise.all([
		openFaultsFor(env.DB, item.id),
		listPages(env.DB),
		loadPanicDeck(env.DB)
	]);
	const titles = new Map(pages.map((p) => [p.slug, p.title]));
	return {
		item,
		faults,
		// Its manual and papers, so a sticker leads to the manual in two taps.
		documents: can(locals.roles, 'library.read')
			? await libraryForGear(env.DB, item.id, { priv: seesPrivate(locals.roles) })
			: [],
		guides: item.guides.flatMap((slug) => {
			const title = titles.get(slug);
			return title ? [{ slug, title }] : [];
		}),
		cards: deck.cards
			.filter((c) => c.gear.some((g) => g.id === item.id))
			.map((c) => ({ slug: c.slug, title: c.title }))
	};
};

export const actions: Actions = {
	// Layout loads do not guard form actions, so check here too.
	report: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'faults.report', url);
		const item = await getGear(env.DB, params.id);
		if (!item) return fail(404, { message: 'That item is not on the list any more.' });
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const r = await reportFault(env.DB, rota, {
			gearId: item.id,
			what: field('what'),
			happenedAt: field('happenedAt'),
			service: field('service'),
			stopping: field('stopping')
		});
		if (r.ok && field('stopping') === 'yes') queuePush();
		if (r.ok) return { message: "Reported. It is on the coordinators' list." };
		if (r.reason === 'limited')
			return fail(429, {
				message: 'That is a lot of reports in a short time. Tell a coordinator in person.'
			});
		return fail(400, { problems: r.problems });
	}
};
