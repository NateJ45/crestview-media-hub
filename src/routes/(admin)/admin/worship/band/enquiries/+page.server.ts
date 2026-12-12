// The worship "Try a Sunday" sign-ups (band and choir) (step 6 of the worship band rota, docs/REFERENCE.md "Worship
// band rota"): enquiries that picked a band job, on the same board as the AV and Creative desks.
// `band.enquiries` (a worship lead, an admin) on every load and action. Always on (Nathan,
// 2026-12-09): the public form always offers band and choir, so their board never hides behind
// `bandRota`. A move is checked against this desk (enquiry-board.ts), writes D1 and the audit log
// and emails nobody. Their optional question shows to these leaders only.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { bringIn } from '#lib/server/bring-in.js';
import { requireCan } from '#lib/server/guards.js';
import { enquiryBoard, moveOnDesk } from '#lib/server/enquiry-board.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'band.enquiries', url);
	return enquiryBoard(locals, 'band');
};

export const actions: Actions = {
	move: async ({ request, locals, url }) => {
		const w = requireCan(locals, 'band.enquiries', url);
		// A worship lead off the Roster has no rota name: their person key, as on the Creative board.
		const r = await moveOnDesk('band', await request.formData(), w.rota || personKey(locals));
		return r.ok ? { ok: true } : fail(r.status, { message: r.message });
	},
	// "Bring them in" on a Joined card (flow audit package 6): the worship role now, the band or
	// choir place now or at their first sign-in. bring-in.ts checks every capability again.
	bringIn: async ({ request, locals, url }) => {
		const w = requireCan(locals, 'band.enquiries', url);
		const f = await request.formData();
		const r = await bringIn(
			env.DB,
			{ rota: w.rota || personKey(locals), roles: locals.roles, by: w.rota || personKey(locals) },
			{ id: f.get('id'), email: f.get('email') },
			env.BETTER_AUTH_SECRET ?? ''
		);
		return r.ok
			? { ok: true, message: r.message }
			: fail(r.status, { message: r.message, field: r.field });
	}
};
