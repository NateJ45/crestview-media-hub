// Booth links (was /admin/setup/integrations, step 11 part 5; now the `?show=booth` part of
// /admin/switches; docs/REFERENCE.md "Booth bridge"): OBS, ProPresenter and the X32, read through
// the bridge on the booth PC. Admins only (integrations.manage), on every load and action. Each
// link is off until switched on here, and read only: nothing in the hub can change the gear.
// Secrets and the booth's addresses are never shown or stored here (Worker secrets and the
// bridge's own config); a Worker setting is only ever a yes or a no.
import { fail, type Actions } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { isBoothProduct } from '#lib/booth-protocol.js';
import { HUB_SERVICES, isServiceKey, SERVICE_STATE, serviceState } from '#lib/hub-services.js';
import { listServices, setService } from '#lib/server/hub-services.js';
import { requireCan } from '#lib/server/guards.js';
import { listIntegrations, setIntegration } from '#lib/server/booth.js';
import { boothLamps } from '#lib/booth.js';

// Is a Worker setting present, by name. Only ever a yes or no: a value never leaves the server.
const has = (name: string) =>
	String((env as unknown as Record<string, unknown>)[name] ?? '').trim() !== '';
const heardFrom = (rows: { heardAt: string | null }[]) => rows.some((r) => !!r.heardAt);

/** The Booth links data, for someone with integrations.manage (checked here, as the old page did). */
export async function boothData(locals: App.Locals, url: URL) {
	requireCan(locals, 'integrations.manage', url);
	const [rows, services] = await Promise.all([listIntegrations(env.DB), listServices(env.DB)]);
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
		lamps: boothLamps(rows, now),
		services: services.map((x) => {
			const st = serviceState(x, x.enabled, has, heardFrom(rows));
			return {
				key: x.key,
				name: x.name,
				what: x.what,
				secrets: x.secrets,
				enabled: x.enabled,
				state: SERVICE_STATE[st.state],
				canSwitchOn: st.canSwitchOn
			};
		})
	};
}

export const boothActions: Actions = {
	// Layout loads do not guard form actions, so this checks its own capability.
	switch: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'integrations.manage', url);
		const f = await request.formData();
		const product = f.get('product');
		if (!isBoothProduct(product)) return fail(400, { message: 'No such link.' });
		const on = f.get('on') === 'yes';
		await setIntegration(env.DB, product, on, rota);
		return { message: on ? 'Switched on. Read only.' : 'Switched off.' };
	},
	// One outside service on or off (README "Hub integrations"); all start off.
	service: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'integrations.manage', url);
		const f = await request.formData();
		const key = f.get('key');
		if (!isServiceKey(key)) return fail(400, { message: 'No such service.' });
		const on = f.get('on') === 'yes';
		if (on) {
			// The page disables this switch; a stale page or a hand-made post gets the same answer.
			const service = HUB_SERVICES.find((s) => s.key === key)!;
			const st = serviceState(service, false, has, heardFrom(await listIntegrations(env.DB)));
			if (!st.canSwitchOn) return fail(400, { message: `${SERVICE_STATE[st.state]}.` });
		}
		await setService(env.DB, key, on, rota);
		return { message: on ? 'Switched on.' : 'Switched off.' };
	}
};
