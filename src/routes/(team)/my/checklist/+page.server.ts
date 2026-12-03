// My checklist: the role checklists for one Sunday. Ticks are saved through ./ticks
// (and queued on the phone while offline); without scripts the form posts here.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { listChecklists, todayIso } from '#lib/server/db.js';
import { checklistSlug } from '#lib/checklists.js';
import { applyTicks, cleanOp, loadChecklist } from '#lib/server/team-ticks.js';
import { listPages } from '#lib/server/wiki.js';
import { helpFor } from '#lib/server/help-links.js';
import { guideForJob } from '#lib/wiki/sections.js';
import { requireCan, requireRole } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	// AV only: the lists are Sound, ProPresenter, Stream and Camera (docs/TEAM-AUDIENCES-PLAN.md slice 5).
	requireCan(locals, 'checklists.use', url);
	// A search result for a step links here with ?show=<list>: that list, to read.
	const show = url.searchParams.get('show');
	const peek = show
		? ((await listChecklists(env.DB)).find((c) => checklistSlug(c.service, c.role) === show) ??
			null)
		: null;
	const [checklist, pages] = await Promise.all([
		loadChecklist(env.DB, locals.rota!, todayIso(), url.searchParams.get('id')),
		listPages(env.DB)
	]);
	// Each list links to its setup guide for that service (the guides link back here).
	const guides: Record<string, { slug: string; title: string } | null> = {};
	// A checklist edited in the hub names its own guide; otherwise the job's usual one.
	for (const l of checklist.lists) {
		const own = l.guide ? pages.find((p) => p.slug === l.guide) : undefined;
		guides[l.role + l.service] = own
			? { slug: own.slug, title: own.title }
			: guideForJob(pages, l.tone, l.service);
	}
	// "Help for this job": the guides and help cards for these jobs, not the guide already linked.
	const exclude = Object.values(guides).flatMap((g) => (g ? [g.slug] : []));
	const help = await helpFor(
		env.DB,
		checklist.lists.map((l) => l.tone),
		{ exclude, pages }
	);
	return { checklist, guides, peek, help };
};

export const actions: Actions = {
	/** No-script fallback: one tick or untick per post. */
	tick: async ({ locals, request, url }) => {
		// Layouts do not guard form actions: only a signed-in rota person (someone off the rota goes
		// to their own page), and of those only the AV team may tick (checklists.use, slice 5).
		requireRole(locals, 'volunteer', url);
		requireCan(locals, 'checklists.use', url);
		const f = await request.formData();
		const op = cleanOp({
			serviceId: f.get('serviceId'),
			step: f.get('step'),
			ticked: f.get('ticked') === '1',
			at: new Date().toISOString()
		});
		if (!op) return fail(400, { message: 'That tick could not be saved.' });
		const r = await applyTicks(env.DB, locals.rota!, [op]);
		if (!r.applied) return fail(400, { message: 'That step is not on your checklist.' });
		return { saved: true };
	}
};
