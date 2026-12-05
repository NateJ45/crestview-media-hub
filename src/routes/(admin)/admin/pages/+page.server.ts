// Public pages: each page and where it stands. "Copy today's words in" makes and publishes a
// page document from the code default for each page that has none, and brings an untouched
// Import copy of older words up to date (both credited to Import; visitors already see the
// default for those). It never overwrites a page a person has saved or published. Each page
// opens in its editor (/admin/pages/<slug>).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { audit } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { listPages, loadPage, seedPages } from '#lib/server/public-pages.js';
import { churchMoment } from '#lib/service-status.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	const pages = await listPages(env.DB);
	// Each card draws the page's outline: the kinds of section visitors see, top to bottom.
	// Five fixed pages, read together (the same reader the public pages use).
	const outlines = await Promise.all(
		pages.map(async (p) =>
			(await loadPage(env.DB, p.slug)).meta.blocks.filter((b) => !b.hidden).map((b) => b.type)
		)
	);
	const missing = pages.filter((p) => p.status === 'missing');
	const toCopy = pages.filter((p) => p.status === 'missing' || p.stale);
	return {
		pages: pages.map((p, i) => ({
			...p,
			outline: outlines[i],
			scheduledWhen: p.scheduledAt ? churchMoment(p.scheduledAt) : null
		})),
		allHere: missing.length === 0,
		canSeed: can(locals.roles, 'pages.publish') && toCopy.length > 0,
		/** Home needs an admin; say so rather than hide it. */
		homeNeedsAdmin:
			toCopy.some((p) => p.slug === 'home') && !can(locals.roles, 'pages.publish.home')
	};
};

export const actions: Actions = {
	/** Copies today's words into missing or untouched pages; never over a person's work. */
	seed: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'pages.publish', url);
		const r = await seedPages(env.DB, (slug) =>
			slug === 'home' ? can(locals.roles, 'pages.publish.home') : true
		);
		await audit(env.DB, rota, 'pages.seed', r);
		if (!r.made.length && !r.refreshed.length) {
			return fail(400, {
				message: r.skipped.length
					? 'Only an admin can copy in the home page.'
					: 'Nothing to copy in: every page is already here.'
			});
		}
		const count = (n: number) => `${n} page${n === 1 ? '' : 's'}`;
		const done = [
			r.made.length ? `Copied in ${count(r.made.length)}, word for word.` : '',
			r.refreshed.length ? `Brought ${count(r.refreshed.length)} up to today's words.` : '',
			'Visitors see no change.',
			r.skipped.length ? 'The home page needs an admin.' : ''
		];
		return { message: done.filter(Boolean).join(' ') };
	}
};
