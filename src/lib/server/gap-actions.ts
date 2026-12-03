// The three form actions that settle an open job, shared by the overview and the Schedule so
// the cover list works in both places without a second write path: "Ask" is an in-app request
// (nobody is emailed), "Take back the ask" withdraws it, and "Put in" is `fillOpenSlot`
// (setSlot with expected '', so a job filled meanwhile is refused, never overwritten).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { fillOpenSlot, type EditDeps } from './admin-actions.js';
import { askableFor } from './admin-data.js';
import { todayIso } from './db.js';
import { requireCan } from './guards.js';
import { queuePush } from './push-run.js';
import { askToCover, withdrawRequest } from './requests.js';
import { startCascade, stopCascade } from './cover-cascade.js';

interface ActionEvent {
	request: Request;
	locals: App.Locals;
	url: URL;
}

const field = (f: FormData, k: string) => String(f.get(k) ?? '');

export function gapActions(deps: (rota: string) => EditDeps) {
	return {
		// "Ask Jordan": an in-app request on Jordan's My Sundays. Nobody is emailed.
		ask: async ({ request, locals, url }: ActionEvent) => {
			const { rota } = requireCan(locals, 'rota.edit', url);
			const f = await request.formData();
			const today = todayIso();
			const serviceId = field(f, 'id');
			const slot = field(f, 'slot');
			const r = await askToCover(
				env.DB,
				rota,
				{
					serviceId,
					slot,
					asked: field(f, 'person'),
					candidates: await askableFor(env.DB, today, serviceId, slot)
				},
				today
			);
			const key = `${serviceId}:${slot}`;
			if (r.ok) queuePush([r.request.asked]);
			return r.ok ? { key, message: r.message } : fail(409, { key, message: r.message });
		},
		// "Ask in turn" (hub setting, off by default): the hub asks the cover list one at a time.
		// Each step is the same ask as above; startCascade refuses while the setting is off.
		askInTurn: async ({ request, locals, url }: ActionEvent) => {
			const { rota } = requireCan(locals, 'rota.edit', url);
			const f = await request.formData();
			const serviceId = field(f, 'id');
			const slot = field(f, 'slot');
			const r = await startCascade(env.DB, rota, { serviceId, slot });
			const key = `${serviceId}:${slot}`;
			if (r.asked) queuePush([r.asked]);
			return r.ok ? { key, message: r.message } : fail(409, { key, message: r.message });
		},
		stopInTurn: async ({ request, locals, url }: ActionEvent) => {
			const { rota } = requireCan(locals, 'rota.edit', url);
			const f = await request.formData();
			const r = await stopCascade(env.DB, rota, field(f, 'cascade'));
			const key = field(f, 'key');
			return r.ok ? { key, message: r.message } : fail(409, { key, message: r.message });
		},
		withdraw: async ({ request, locals, url }: ActionEvent) => {
			const { rota } = requireCan(locals, 'rota.edit', url);
			const f = await request.formData();
			const r = await withdrawRequest(env.DB, rota, field(f, 'request'));
			const key = field(f, 'key');
			return r.ok ? { key, message: r.message } : fail(409, { key, message: r.message });
		},
		// Put someone in straight away (setSlot with expected '').
		fillNow: async ({ request, locals, url }: ActionEvent) => {
			const { rota } = requireCan(locals, 'rota.edit', url);
			const f = await request.formData();
			const r = await fillOpenSlot(deps(rota), rota, {
				id: field(f, 'id'),
				slot: field(f, 'slot'),
				person: field(f, 'person')
			});
			const key = `${field(f, 'id')}:${field(f, 'slot')}`;
			if (!r.ok) return fail(r.status, { key, message: r.message });
			return { key, message: `${field(f, 'person')} is on the rota for it now.` };
		}
	};
}
