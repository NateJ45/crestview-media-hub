// The band's "Try a Sunday" sign-ups (step 6 of the worship band rota, docs/REFERENCE.md "Worship
// band rota"): enquiries that picked a band job, on the same board as the AV and Creative desks.
// `band.enquiries` (a worship lead, an admin) on every load and action. Always on (Nathan,
// 2026-12-09): the public form always offers band and choir, so their board never hides behind
// `bandRota`. A move is checked against this desk (enquiry-board.ts), writes D1 and the audit log
// and emails nobody. Their optional question shows to these leaders only.
import { fail } from '@sveltejs/kit';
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
	}
};
