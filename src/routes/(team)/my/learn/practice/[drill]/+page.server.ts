// One drill: your own result, the guides that exist for it, and for "Which first?" the help
// cards, read through their own loader (no booth detail lives in the drill).
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { FAULTS } from '#lib/practice/find-fault.js';
import { drillById } from '#lib/practice/drills.js';
import { requireCan } from '#lib/server/guards.js';
import { listPanicRecords } from '#lib/server/panic-cards.js';
import { personKey } from '#lib/server/person-key.js';
import { drillResults } from '#lib/server/practice.js';
import { traceMaps } from '#lib/server/trace-drill.js';
import { listPages } from '#lib/server/wiki.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	requireCan(locals, 'practice.play', url);
	depends('rota:data');
	const drill = drillById(params.drill);
	if (!drill) error(404, 'There is no drill by that name.');
	// A drill played somewhere else (Find the control lives on the sound desk trainer).
	if (drill.href) redirect(307, drill.href);
	const [results, pages, records, maps] = await Promise.all([
		drillResults(env.DB, personKey(locals)),
		listPages(env.DB),
		drill.id === 'which-first' && can(locals.roles, 'gear.read')
			? listPanicRecords(env.DB)
			: Promise.resolve([]),
		// "Trace the signal" is made from the live booth maps, for people who may read them.
		drill.id === 'trace-the-signal' && can(locals.roles, 'gear.read')
			? traceMaps(env.DB)
			: Promise.resolve([])
	]);
	const wanted = drill.id === 'find-the-fault' ? new Set(FAULTS.map((f) => f.guide)) : new Set();
	return {
		id: drill.id,
		result: results.find((r) => r.drill === drill.id) ?? null,
		maps,
		guides: pages.filter((p) => wanted.has(p.slug)).map((p) => ({ slug: p.slug, title: p.title })),
		cards: records
			.filter((c) => !c.archived)
			.map((c) => ({
				slug: c.slug,
				title: c.title,
				tries: c.tries.map((t) => ({ text: t.text }))
			}))
	};
};
