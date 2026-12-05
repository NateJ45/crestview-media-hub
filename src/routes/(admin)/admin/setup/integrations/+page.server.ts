// Booth links (docs/REFERENCE.md "Booth bridge"): OBS, ProPresenter and the X32, read through the bridge
// on the booth PC. Admins only (integrations.manage), on every load and action. Each link is off
// until switched on here, and read only: nothing in the hub can change the gear. Secrets and the
// booth's addresses are never shown or stored here (Worker secrets and the bridge's own config).
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { isBoothProduct } from '#lib/booth-protocol.js';
import { requireCan } from '#lib/server/guards.js';
import { listIntegrations, setIntegration } from '#lib/server/booth.js';
import { boothLamps } from '#lib/booth.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'integrations.manage', url);
	const rows = await listIntegrations(env.DB);
	const now = new Date();
	const heard = rows
		.map((r) => r.heardAt)
		.filter((x): x is string => !!x)
		.sort()
		.at(-1);
	return {
		now: now.toISOString(),
		heard: heard ?? null,
		links: rows.map((r) => ({
			product: r.product,
			enabled: r.enabled,
			mode: r.mode,
			heardAt: r.heardAt,
			updatedBy: r.updatedBy,
			updatedAt: r.updatedAt
		})),
		// The lamps the team would see now, so an admin can check before a Sunday.
		lamps: boothLamps(rows, now)
	};
};

export const actions: Actions = {
	// Layout loads do not guard form actions, so this checks its own capability.
	switch: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'integrations.manage', url);
		const f = await request.formData();
		const product = f.get('product');
		if (!isBoothProduct(product)) return fail(400, { message: 'No such link.' });
		const on = f.get('on') === 'yes';
		await setIntegration(env.DB, product, on, rota);
		return { message: on ? 'Switched on. Read only.' : 'Switched off.' };
	}
};
