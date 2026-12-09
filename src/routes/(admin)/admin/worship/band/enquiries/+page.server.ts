// The band's "Try a Sunday" sign-ups (step 6 of the worship band rota, docs/REFERENCE.md "Worship
// band rota"): enquiries that picked a band job, on the same board as the AV and Creative desks.
// `band.enquiries` (a worship lead, an admin) on every load and action, dark behind `bandRota`
// (a plain 404 off). A move is checked against this desk (enquiry-board.ts), writes D1 and the
// audit log and emails nobody. Their optional question shows to these leaders only.
import { fail } from '@sveltejs/kit';
import { requireBand } from '#lib/server/band-route.js';
import { enquiryBoard, moveOnDesk } from '#lib/server/enquiry-board.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	await requireBand(locals, url, 'band.enquiries');
	return enquiryBoard(locals, 'band');
};

export const actions: Actions = {
	move: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.enquiries');
		// A worship lead off the Roster has no rota name: their person key, as on the Creative board.
		const r = await moveOnDesk('band', await request.formData(), w.rota || personKey(locals));
		return r.ok ? { ok: true } : fail(r.status, { message: r.message });
	}
};
