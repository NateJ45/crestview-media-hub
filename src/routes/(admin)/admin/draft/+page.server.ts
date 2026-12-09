// Draft rota: the helper's suggestions (rota.draft; accepting also needs rota.edit) over the saved
// draft. Contract 1.9: coordinators edit its cells (`draft`, setDraftCell), make a new one (`fill`,
// only while the Sheet is the master) and copy it into blank Schedule cells (`apply`). Each goes
// through callAction: with AV_IN_HUB on, av-rota.ts answers them from the hub's draft (`av_draft`,
// one guarded write each), otherwise the Sheet's script does. Nothing here writes D1 directly.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { draftData } from '#lib/server/admin-data.js';
import { editActions } from '#lib/server/admin-route.js';
import { avInHub } from '#lib/server/av-rota.js';
import { addDays, servicesInRange, todayIso } from '#lib/server/db.js';
import { draftRotaNews } from '#lib/server/draft-news.js';
import { runApplyDraft, runFillDraft } from '#lib/server/draft-run.js';
import { requireCan } from '#lib/server/guards.js';
import { acceptPicks, draftHelper, rangeOf } from '#lib/server/rota-draft.js';
import { requestPull } from '#lib/server/sync.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const weeks = rangeOf(url.searchParams.get('weeks'));
	const today = todayIso();
	const [sheet, helper, rows] = await Promise.all([
		draftData(env.DB),
		can(locals.roles, 'rota.draft') ? draftHelper(env.DB, today, weeks) : null,
		// The Schedule's own rows, only so the copy can say how many jobs it would fill.
		servicesInRange(env.DB, today, addDays(today, 400))
	]);
	return {
		...sheet,
		helper,
		schedule: rows.map(({ id, date, slots, away }) => ({ id, date, slots, away })),
		today,
		// A new Sheet draft only while the Sheet is the master.
		sheetFill: !avInHub(env),
		canNews: can(locals.roles, 'news.edit'),
		canEdit: can(locals.roles, 'rota.edit'),
		canRun: can(locals.roles, 'rota.draft') && can(locals.roles, 'rota.edit')
	};
};

const deps = (rota: string) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
});

export const actions: Actions = {
	// One Draft Rota cell, with the Sheet's `expected` check (rota.edit, as the Schedule).
	...editActions(['draft'], deps),
	fill: async ({ request, locals, url }) => {
		requireCan(locals, 'rota.draft', url);
		const { rota } = requireCan(locals, 'rota.edit', url);
		const r = await runFillDraft(await request.formData(), rota, deps(rota));
		return r.ok
			? { run: 'fill', message: r.message }
			: fail(r.status, { run: 'fill', message: r.message });
	},
	apply: async ({ request, locals, url }) => {
		requireCan(locals, 'rota.draft', url);
		const { rota } = requireCan(locals, 'rota.edit', url);
		const r = await runApplyDraft(await request.formData(), rota, deps(rota), todayIso());
		return r.ok
			? { run: 'apply', message: r.message }
			: fail(r.status, { run: 'apply', message: r.message });
	},
	// After a copy: a DRAFT Team news item with generic words (never published or sent), the same
	// path and capability as writing news at /admin/news. The page links to its editor.
	newsDraft: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'news.edit', url);
		const r = await draftRotaNews(env.DB, rota);
		return r.ok
			? { run: 'news', slug: r.doc.slug, message: 'A draft is ready. Nothing has been sent.' }
			: fail(400, { run: 'news', message: 'The news draft could not be made. Please try again.' });
	},
	// One `pick` field per suggestion accepted: "serviceId|slot|name".
	accept: async ({ request, locals, url }) => {
		requireCan(locals, 'rota.draft', url);
		const { rota } = requireCan(locals, 'rota.edit', url);
		const picks = (await request.formData())
			.getAll('pick')
			.map(String)
			.slice(0, 12)
			.map((v) => {
				const [serviceId = '', slot = '', person = ''] = v.split('|');
				return { serviceId, slot, person };
			});
		const r = await acceptPicks(deps(rota), rota, picks, todayIso());
		return r.ok ? r : fail(409, { ...r });
	}
};
