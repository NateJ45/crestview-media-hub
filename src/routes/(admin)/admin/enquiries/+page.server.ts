// The "Try a Sunday" enquiries as one board for the AV and Creative desks (docs/LEADER-PAGES-PLAN.md
// step 3): AV's cards picked a booth job or "Not sure yet", Creative's Photo or Video or "Not sure
// yet" (decision 12 of docs/CREATIVE-SPLIT-PLAN.md). The workspace picks the desk; `?team=` (the old
// Creative address and the leaders' email) asks for one. Reading and moving both need
// `enquiries.read` for the desk (the capability that guards the contact details); every action
// checks it again because layout loads do not guard form actions. A move writes D1 and the audit
// log and emails nobody.
import { error, fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { flagsWithDesk } from '#lib/admin-nav.js';
import { requireCan } from '#lib/server/guards.js';
import { boardDesk, enquiryBoard, moveOnDesks } from '#lib/server/enquiry-board.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, parent }) => {
	requireCan(locals, 'enquiries.read', url);
	const workspace = flagsWithDesk(locals.roles, url.pathname, await parent()).team;
	const desk = boardDesk(locals.roles, url.searchParams.get('team'), workspace);
	if (!desk) error(404, 'Not found');
	return enquiryBoard(locals, desk);
};

export const actions: Actions = {
	move: async ({ request, locals, url }) => {
		requireCan(locals, 'enquiries.read', url);
		const desks = (['av', 'creative'] as const).filter((t) =>
			can(locals.roles, 'enquiries.read', t)
		);
		// A Creative lead off the Roster has no rota name: their person key, as on the Creative Today.
		const r = await moveOnDesks(desks, await request.formData(), locals.rota || personKey(locals));
		return r.ok ? { ok: true } : fail(r.status, { message: r.message });
	}
};
