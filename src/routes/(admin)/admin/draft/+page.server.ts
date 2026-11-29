// Draft rota: the helper's suggestions (rota.draft; accepting also needs rota.edit) over the
// Sheet's own Draft Rota tab, which stays read only.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { draftData } from '#lib/server/admin-data.js';
import { todayIso } from '#lib/server/db.js';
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
	return { ...sheet, helper, canEdit: can(locals.roles, 'rota.edit') };
};

export const actions: Actions = {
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
		const deps = { env, db: env.DB, refresh: () => requestPull(env, true, rota) };
		const r = await acceptPicks(deps, rota, picks, todayIso());
		return r.ok ? r : fail(409, { ...r });
	}
};
