// The "Try a Sunday" enquiries as a board, on the AV desk: enquiries that picked a booth job or
// "Not sure yet" (decision 12; the Creative desk's board is /admin/creative/enquiries). Reading
// and moving both need `enquiries.read` (the capability that guards the contact details); every
// action checks it again because layout loads do not guard form actions. A move writes D1 and the
// audit log and emails nobody.
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { enquiryBoard, moveOnDesk } from '#lib/server/enquiry-board.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'enquiries.read', url);
	return enquiryBoard(locals, 'av');
};

export const actions: Actions = {
	move: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'enquiries.read', url);
		const r = await moveOnDesk('av', await request.formData(), rota);
		return r.ok ? { ok: true } : fail(r.status, { message: r.message });
	}
};
