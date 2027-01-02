// The three form actions that settle an open job, shared by the overview and the Schedule so
// the cover list works in both places without a second write path: "Ask" is an in-app request
// (nobody is emailed), "Take back the ask" withdraws it, and "Put in" is `fillOpenSlot`
// (setSlot with expected '', so a job filled meanwhile is refused, never overwritten).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { fillOpenSlot, type EditDeps } from './admin-actions.js';
import { askableFor } from './admin-data.js';
import { todayIso } from './db.js';
import { deskDeps, NO_SHEET_BY, OTHER_DESK, requireDesk } from './admin-route.js';
import { slotTeam } from '#lib/rota-teams.js';
import type { LeaderTeam } from '#lib/capabilities.js';
import { queuePush } from './push-run.js';
import { askToCover, withdrawRequest } from './requests.js';
import { startCascade, stopCascade } from './cover-cascade.js';
import { seatTold } from './told.js';

interface ActionEvent {
	request: Request;
	locals: App.Locals;
	url: URL;
}

const field = (f: FormData, k: string) => String(f.get(k) ?? '');

/** The slot an ask or an "Ask in turn" is about, to check it is this desk's (or null). */
export async function slotOf(table: 'slot_requests' | 'cover_cascades', id: string) {
	const row = await env.DB.prepare(`SELECT slot FROM ${table} WHERE id = ?`)
		.bind(id)
		.first<{ slot: string }>()
		.catch(() => null);
	return row?.slot ?? null;
}

/**
 * The cover actions for one Leaders desk (docs/CREATIVE-SPLIT-PLAN.md step 2): each checks, on the
 * server, that the job is this desk's team's (Photo and Video on Creative, the six on AV).
 */
export function gapActions(deps: (rota: string) => EditDeps, desk: LeaderTeam = 'av') {
	const guard = (locals: App.Locals, url: URL) => requireDesk(locals, desk, url, 'rota.edit');
	const mine = (slot: string | null) => !!slot && slotTeam(slot) === desk;
	return {
		// "Ask Jordan": an in-app request on Jordan's My Sundays. Nobody is emailed.
		ask: async ({ request, locals, url }: ActionEvent) => {
			const { rota } = guard(locals, url);
			const f = await request.formData();
			const today = todayIso();
			const serviceId = field(f, 'id');
			const slot = field(f, 'slot');
			if (!mine(slot)) return fail(403, { key: `${serviceId}:${slot}`, message: OTHER_DESK });
			const r = await askToCover(
				env.DB,
				rota,
				{
					serviceId,
					slot,
					asked: field(f, 'person'),
					candidates: await askableFor(env.DB, today, serviceId, slot, true)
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
			const { rota } = guard(locals, url);
			const f = await request.formData();
			const serviceId = field(f, 'id');
			const slot = field(f, 'slot');
			if (!mine(slot)) return fail(403, { key: `${serviceId}:${slot}`, message: OTHER_DESK });
			const r = await startCascade(env.DB, rota, { serviceId, slot });
			const key = `${serviceId}:${slot}`;
			if (r.asked) queuePush([r.asked]);
			return r.ok ? { key, message: r.message } : fail(409, { key, message: r.message });
		},
		stopInTurn: async ({ request, locals, url }: ActionEvent) => {
			const { rota } = guard(locals, url);
			const f = await request.formData();
			const key = field(f, 'key');
			if (!mine(await slotOf('cover_cascades', field(f, 'cascade'))))
				return fail(403, { key, message: OTHER_DESK });
			const r = await stopCascade(env.DB, rota, field(f, 'cascade'));
			return r.ok ? { key, message: r.message } : fail(409, { key, message: r.message });
		},
		withdraw: async ({ request, locals, url }: ActionEvent) => {
			const { rota } = guard(locals, url);
			const f = await request.formData();
			const key = field(f, 'key');
			if (!mine(await slotOf('slot_requests', field(f, 'request'))))
				return fail(403, { key, message: OTHER_DESK });
			const r = await withdrawRequest(env.DB, rota, field(f, 'request'));
			return r.ok ? { key, message: r.message } : fail(409, { key, message: r.message });
		},
		// Put someone in straight away (setSlot with expected '').
		fillNow: async ({ request, locals, url }: ActionEvent) => {
			const { rota } = guard(locals, url);
			const f = await request.formData();
			const key = `${field(f, 'id')}:${field(f, 'slot')}`;
			if (!mine(field(f, 'slot'))) return fail(403, { key, message: OTHER_DESK });
			const d = await deskDeps(desk, rota, deps);
			if (!d) return fail(409, { key, message: NO_SHEET_BY });
			const r = await fillOpenSlot(d, rota, {
				id: field(f, 'id'),
				slot: field(f, 'slot'),
				person: field(f, 'person')
			});
			if (!r.ok) return fail(r.status, { key, message: r.message });
			const person = field(f, 'person');
			const told = await seatTold(d, rota, {
				id: field(f, 'id'),
				slot: field(f, 'slot'),
				was: '',
				now: person
			});
			return { key, message: `${person} is on it now.`, told };
		}
	};
}
