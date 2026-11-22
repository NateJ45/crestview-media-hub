// Public pages: the eight pages and where each stands. "Copy today's words in" makes and
// publishes a page document from the code default for each page that has none (credited to
// Import), so the live pages read from documents with no visible change. Each page opens in its
// editor (/admin/pages/<slug>).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { audit } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { listPages, seedPages } from '#lib/server/public-pages.js';
import { churchMoment } from '#lib/service-status.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	const pages = await listPages(env.DB);
	const missing = pages.filter((p) => p.status === 'missing');
	return {
		pages: pages.map((p) => ({
			...p,
			scheduledWhen: p.scheduledAt ? churchMoment(p.scheduledAt) : null
		})),
		allHere: missing.length === 0,
		canSeed: can(locals.roles, 'pages.publish') && missing.length > 0,
		/** Home needs an admin; say so rather than hide it. */
		homeNeedsAdmin:
			missing.some((p) => p.slug === 'home') && !can(locals.roles, 'pages.publish.home')
	};
};

export const actions: Actions = {
	/** Creates and publishes any missing page from today's code; never overwrites one. */
	seed: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'pages.publish', url);
		const r = await seedPages(env.DB, (slug) =>
			slug === 'home' ? can(locals.roles, 'pages.publish.home') : true
		);
		await audit(env.DB, rota, 'pages.seed', r);
		if (!r.made.length) {
			return fail(400, {
				message: r.skipped.length
					? 'Only an admin can copy in the home page.'
					: 'Nothing to copy in: every page is already here.'
			});
		}
		const n = r.made.length;
		return {
			message: `Copied in ${n} page${n === 1 ? '' : 's'}, word for word. They are live and look the same as before.${r.skipped.length ? ' The home page needs an admin.' : ''}`
		};
	}
};
