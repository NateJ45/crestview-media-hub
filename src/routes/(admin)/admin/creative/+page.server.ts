// Today on the Creative Leaders desk (docs/CREATIVE-SPLIT-PLAN.md step 1, docs/REFERENCE.md
// "Leaders desks"): the Creative rows of Needs you. Only a lead of Creative (or an admin) opens it;
// anyone else, an AV-only leader included, gets a plain 404. No AV rota data is read here.
import { env, waitUntil } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan, requireLead } from '#lib/server/guards.js';
import { creativeDesk, enquiriesFor } from '#lib/server/creative-desk.js';
import { getEnquiry, setEnquiryStatus } from '#lib/server/enquiries.js';
import { todayIso } from '#lib/server/db.js';
import { notifyChat, settleReport, viewerOf } from '#lib/server/chat.js';
import { personKey } from '#lib/server/person-key.js';
import { fmtDay } from '../format.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireLead(locals, 'creative', url, 'rota.read');
	depends('rota:data');
	const desk = await creativeDesk(env.DB, locals.roles, viewerOf(locals), todayIso(), fmtDay);
	return { ...desk, loadedAt: Date.now() };
};

/** An enquiry this desk may answer: it exists and picked Photo, Video or "Not sure yet". */
async function ownEnquiry(f: FormData): Promise<number | null> {
	const id = Number(f.get('id'));
	if (!Number.isInteger(id) || id <= 0) return null;
	const e = await getEnquiry(env.DB, id);
	return e && enquiriesFor([e], 'creative').length ? id : null;
}

export const actions: Actions = {
	// "Answered": out of the "to answer" list. Kept, never deleted; the same write as the AV desk.
	enquiryDone: async ({ request, locals, url }) => {
		const { rota } = requireLead(locals, 'creative', url, 'enquiries.read');
		const id = await ownEnquiry(await request.formData());
		if (!id) return fail(404, { message: 'That enquiry is not there any more.' });
		await setEnquiryStatus(env.DB, id, 'contacted', rota || personKey(locals));
		return { ok: true };
	},
	// A chat report, settled from Needs you (hub-wide row): the same decision as the AV desk.
	chatReport: async ({ request, locals, url }) => {
		requireLead(locals, 'creative', url);
		requireCan(locals, 'chat.moderate', url);
		const f = await request.formData();
		const decision = f.get('decision') === 'hide' ? 'hide' : 'keep';
		const r = await settleReport(env.DB, viewerOf(locals), Number(f.get('id')), decision);
		if (!r.ok) return fail(409, { message: 'That report has already been settled.' });
		if (r.rev) waitUntil(notifyChat(env, r.roomId, r.rev));
		return {
			message:
				decision === 'hide' ? 'Hidden. Leaders can still read it.' : 'Kept. The report is closed.'
		};
	},
	// Undo for "Answered": back to New.
	enquiryBack: async ({ request, locals, url }) => {
		const { rota } = requireLead(locals, 'creative', url, 'enquiries.read');
		const id = await ownEnquiry(await request.formData());
		if (!id) return fail(404, { message: 'That enquiry is not there any more.' });
		await setEnquiryStatus(env.DB, id, 'new', rota || personKey(locals));
		return { ok: true };
	}
};
