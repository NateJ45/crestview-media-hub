// The Creative half of Needs you (/admin; docs/REFERENCE.md "Leaders desks"): the Photo and Video rows
// and what decides them. It was a page of its own at /admin/creative until 2026-12-19; that address
// forwards to /admin and still answers these actions for a tab left open on an older build.
// Only someone who may see the Creative desk (`mayView`) is given any of it, left out on the server.
import { env, waitUntil } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan, requireLead } from './guards.js';
import { creativeDesk, enquiriesFor } from './creative-desk.js';
import { getEnquiry, setEnquiryStatus } from './enquiries.js';
import { todayIso } from './db.js';
import { notifyChat, settleReport, viewerOf } from './chat.js';
import { personKey } from './person-key.js';
import { can, mayView } from '#lib/capabilities.js';
import { gapActions } from './gap-actions.js';
import { learnActions } from './learn-actions.js';
import { deskDeps, NO_SHEET_BY, OTHER_DESK, requireDesk } from './admin-route.js';
import { approveSwap, refuseSwap, reopenSwap, swapTeamOf } from './swaps.js';
import { requestPull } from './sync.js';
import { fmtDay } from '#lib/admin-format.js';
import { snoozeActions } from './queue-snooze.js';
import type { Actions } from '@sveltejs/kit';

/** The Creative rows and what settles them, or null for anyone who may not see that desk. */
export async function creativeNeeds(locals: App.Locals, db: D1Database, today: string) {
	if (!mayView(locals.roles, 'creative') || !can(locals.roles, 'rota.read', 'creative'))
		return null;
	const desk = await creativeDesk(db, locals.roles, viewerOf(locals), today, fmtDay);
	return {
		...desk,
		canEdit: can(locals.roles, 'rota.edit', 'creative'),
		canApprove: can(locals.roles, 'swaps.approve', 'creative')
	};
}

const deps = (rota: string) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
});

/** A swap this desk may settle: a lead of Creative, and the swap's jobs are Photo or Video. */
async function creativeSwap(locals: App.Locals, url: URL, request: Request) {
	const { rota } = requireDesk(locals, 'creative', url, 'swaps.approve');
	const id = String((await request.formData()).get('swap') ?? '');
	const team = await swapTeamOf(env.DB, id);
	return { rota, id, mine: team === 'creative' };
}

/** An enquiry this desk may answer: it exists and picked Photo, Video or "Not sure yet". */
async function ownEnquiry(f: FormData): Promise<number | null> {
	const id = Number(f.get('id'));
	if (!Number.isInteger(id) || id <= 0) return null;
	const e = await getEnquiry(env.DB, id);
	return e && enquiriesFor([e], 'creative').length ? id : null;
}

export const creativeNeedsActions = {
	// "Remind me later" and "Bring back" on a Needs you row (queue-snooze.ts).
	...snoozeActions(),
	// Cover for a Photo or Video job (Ask, Ask in turn, Put in): the AV desk's actions, checked
	// for this desk and for a Creative job on the server (gap-actions.ts).
	...gapActions(deps, 'creative'),
	// Approve or "Not this time" on an ask to learn Photo or Video (learn-actions.ts).
	...learnActions('creative'),
	// Agreed Photo and Video swaps: two guarded setSlot writes, under a Setup C10 name (sheet-by.ts).
	approveSwap: async ({ request, locals, url }) => {
		const { rota, id, mine } = await creativeSwap(locals, url, request);
		if (!mine) return fail(403, { message: OTHER_DESK });
		const d = await deskDeps('creative', rota, deps);
		if (!d) return fail(409, { message: NO_SHEET_BY });
		const r = await approveSwap(d, rota, id, todayIso());
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	refuseSwap: async ({ request, locals, url }) => {
		const { rota, id, mine } = await creativeSwap(locals, url, request);
		if (!mine) return fail(403, { message: OTHER_DESK });
		const r = await refuseSwap(env.DB, rota, id);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	reopenSwap: async ({ request, locals, url }) => {
		const { rota, id, mine } = await creativeSwap(locals, url, request);
		if (!mine) return fail(403, { message: OTHER_DESK });
		const r = await reopenSwap(env.DB, rota, id);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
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
} satisfies Actions;
