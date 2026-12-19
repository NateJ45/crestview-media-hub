// The AV half of what Needs you (/admin) can settle: asks, swaps, sign-ups, offers and chat reports.
// `needs-actions.ts` picks this half or the Creative one (needs-creative.ts) by what the row is about.
import { env, waitUntil } from 'cloudflare:workers';
import { fail, type Actions } from '@sveltejs/kit';
import { OTHER_DESK } from './admin-route.js';
import { notifyChat, settleReport, viewerOf } from './chat.js';
import { todayIso } from './db.js';
import { setEnquiryStatus } from './enquiries.js';
import { gapActions } from './gap-actions.js';
import { requireCan } from './guards.js';
import { learnActions } from './learn-actions.js';
import { snoozeActions } from './queue-snooze.js';
import { acceptOffer } from './slot-offers.js';
import { approveSwap, refuseSwap, reopenSwap, swapTeamOf } from './swaps.js';
import { requestPull } from './sync.js';

const field = (f: FormData, k: string) => String(f.get(k) ?? '');
const editDeps = (rota: string) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
});

export const avNeedsActions = {
	// "Remind me later" and "Bring back" on a Needs you row (queue-snooze.ts).
	...snoozeActions(),
	// The one action that writes a swap to the Sheet: two setSlot calls with `expected`.
	approveSwap: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'swaps.approve', url);
		const id = String((await request.formData()).get('swap') ?? '');
		// Photo and Video swaps are settled on the Creative desk.
		if ((await swapTeamOf(env.DB, id)) === 'creative') return fail(403, { message: OTHER_DESK });
		const r = await approveSwap(editDeps(rota), rota, id, todayIso());
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	refuseSwap: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'swaps.approve', url);
		const id = String((await request.formData()).get('swap') ?? '');
		// Photo and Video swaps are settled on the Creative desk.
		if ((await swapTeamOf(env.DB, id)) === 'creative') return fail(403, { message: OTHER_DESK });
		const r = await refuseSwap(env.DB, rota, id);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	// "Bring it back": only the leader who pressed "Keep as it is", for two minutes (one guarded
	// write in reopenSwap). Nothing reaches the Sheet.
	reopenSwap: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'swaps.approve', url);
		const id = String((await request.formData()).get('swap') ?? '');
		// Photo and Video swaps are settled on the Creative desk.
		if ((await swapTeamOf(env.DB, id)) === 'creative') return fail(403, { message: OTHER_DESK });
		const r = await reopenSwap(env.DB, rota, id);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	// Undo for "Answered": back to New, so it is in the queue again. Kept, never deleted.
	enquiryBack: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'enquiries.read', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0) return fail(400, { message: 'No enquiry given.' });
		const ok = await setEnquiryStatus(env.DB, id, 'new', rota);
		return ok ? { ok: true } : fail(404, { message: 'That enquiry is not there any more.' });
	},
	// Layout loads do not guard form actions, so check the role here too.
	enquiryDone: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'enquiries.read', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0) return fail(400, { message: 'No enquiry given.' });
		// Kept, not deleted: it only leaves the "to answer" list.
		const ok = await setEnquiryStatus(env.DB, id, 'contacted', rota);
		return ok ? { ok: true } : fail(404, { message: 'That enquiry is not there any more.' });
	},
	// A chat report, settled from Needs you (team chat step 4): Hide the message (setHidden) or Keep
	// it. Either closes every open report on that message. Nothing is deleted, nobody is told.
	chatReport: async ({ request, locals, url }) => {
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
	// Ask, take back the ask, and put someone in: shared with the Schedule (gap-actions.ts).
	...gapActions(editDeps),
	// Approve or "Not this time" on an ask to learn an AV job (learn-actions.ts).
	...learnActions('av'),
	// A volunteer's "I can do this": the same fill (setSlot, expected ''), then the offer is
	// marked accepted. A slot filled meanwhile is refused and the offer goes stale.
	acceptOffer: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const offer = field(await request.formData(), 'offer');
		const r = await acceptOffer(editDeps(rota), rota, offer, todayIso());
		const key = `offer:${offer}`;
		return r.ok ? { key, message: r.message } : fail(r.status, { key, message: r.message });
	}
} satisfies Actions;
