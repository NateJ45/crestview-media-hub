// Today on the Creative Leaders desk (docs/CREATIVE-SPLIT-PLAN.md steps 1 and 2, docs/REFERENCE.md
// "Leaders desks" and "Creative leaders' desk"): the Creative rows of Needs you, Photo and Video
// cover and swaps included. Only a lead of Creative (or an admin) opens it; anyone else, an
// AV-only leader included, gets a plain 404. No AV job is read or written here.
import { env, waitUntil } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan, requireLead } from '#lib/server/guards.js';
import { creativeDesk, enquiriesFor } from '#lib/server/creative-desk.js';
import { getEnquiry, setEnquiryStatus } from '#lib/server/enquiries.js';
import { todayIso } from '#lib/server/db.js';
import { notifyChat, settleReport, viewerOf } from '#lib/server/chat.js';
import { personKey } from '#lib/server/person-key.js';
import { can } from '#lib/capabilities.js';
import { cascadeOn } from '#lib/server/hub-settings.js';
import { gapActions } from '#lib/server/gap-actions.js';
import { learnActions } from '#lib/server/learn-actions.js';
import { deskDeps, NO_SHEET_BY, OTHER_DESK, requireDesk } from '#lib/server/admin-route.js';
import { approveSwap, refuseSwap, reopenSwap, swapTeamOf } from '#lib/server/swaps.js';
import { requestPull } from '#lib/server/sync.js';
import { fmtDay } from '../format.js';
import { otherDesks } from '#lib/server/all-needs.js';
import { needsItems, overviewOnce } from '#lib/server/rail.js';
import { scheduleWeek } from '#lib/schedule-link.js';
import { activeSnoozes, snoozeActions } from '#lib/server/queue-snooze.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireLead(locals, 'creative', url, 'rota.read');
	depends('rota:data');
	const today = todayIso();
	const [desk, inTurn, others, cover, snoozes] = await Promise.all([
		creativeDesk(env.DB, locals.roles, viewerOf(locals), today, fmtDay),
		cascadeOn(env.DB),
		// "All teams" (flow audit package 5): the other desks this person leads; [] for one team.
		otherDesks(env.DB, locals.roles, viewerOf(locals), today, 'creative', () =>
			needsItems(locals, env.DB, locals.roles, today)
		).catch(() => []),
		// "Is Sunday covered?", the same line as the AV Today's (sunday-cover.ts).
		overviewOnce(locals, env.DB, today)
			.then((o) => o.cover)
			.catch(() => null),
		// Rows this leader put off with "Remind me later" (queue-snooze.ts).
		activeSnoozes(env.DB, personKey(locals), today)
	]);
	return {
		...desk,
		others,
		snoozes,
		today,
		cover,
		coverHref: cover ? scheduleWeek(cover.date) : '',
		inTurn,
		canEdit: can(locals.roles, 'rota.edit', 'creative'),
		canApprove: can(locals.roles, 'swaps.approve', 'creative'),
		// "Post a shoot" in the header: the shoot board's own form (/admin/shoots?new=1).
		canPostShoot: can(locals.roles, 'shoots.manage'),
		loadedAt: Date.now()
	};
};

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

export const actions: Actions = {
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
};
