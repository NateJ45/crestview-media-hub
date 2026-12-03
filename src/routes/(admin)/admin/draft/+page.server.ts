// Draft rota: the helper's suggestions (rota.draft; accepting also needs rota.edit) over the
// Sheet's own Draft Rota tab. Contract 1.9: coordinators edit its cells (`draft`, setDraftCell),
// make a new one (`fill`, the Sheet's fillDraftRota) and copy it into blank Schedule cells
// (`apply`, applyDraftRota). Each is one named, signed action; nothing writes D1 directly.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { draftData } from '#lib/server/admin-data.js';
import { editActions } from '#lib/server/admin-route.js';
import { todayIso } from '#lib/server/db.js';
import { runApplyDraft, runFillDraft } from '#lib/server/draft-run.js';
import { requireCan } from '#lib/server/guards.js';
import { acceptPicks, draftHelper, rangeOf } from '#lib/server/rota-draft.js';
import { requestPull } from '#lib/server/sync.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const weeks = rangeOf(url.searchParams.get('weeks'));
	const [sheet, helper] = await Promise.all([
		draftData(env.DB),
		can(locals.roles, 'rota.draft') ? draftHelper(env.DB, todayIso(), weeks) : null
	]);
	return {
		...sheet,
		helper,
		today: todayIso(),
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
