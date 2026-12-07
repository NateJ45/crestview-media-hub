// The Creative desk's "Try a Sunday" board (docs/CREATIVE-SPLIT-PLAN.md step 2): enquiries that
// picked Photo or Video, or "Not sure yet" (decision 12). A lead of Creative or an admin only; a
// plain 404 for anyone else. A move is checked against this desk (enquiry-board.ts) and emails nobody.
import { fail } from '@sveltejs/kit';
import { requireLead } from '#lib/server/guards.js';
import { enquiryBoard, moveOnDesk } from '#lib/server/enquiry-board.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireLead(locals, 'creative', url, 'enquiries.read');
	return enquiryBoard(locals, 'creative');
};

export const actions: Actions = {
	move: async ({ request, locals, url }) => {
		const { rota } = requireLead(locals, 'creative', url, 'enquiries.read');
		// A Creative lead off the Roster has no rota name: their person key, as on the Creative Today.
		const r = await moveOnDesk('creative', await request.formData(), rota || personKey(locals));
		return r.ok ? { ok: true } : fail(r.status, { message: r.message });
	}
};
