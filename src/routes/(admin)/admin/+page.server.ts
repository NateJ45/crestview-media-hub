import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { can } from '#lib/server/access.js';
import { fillOpenSlot } from '#lib/server/admin-actions.js';
import { askableFor } from '#lib/server/admin-data.js';
import { backupStatus } from '#lib/server/backup.js';
import { ENQUIRY_JOB_WORDS, listEnquiries, setEnquiryStatus } from '#lib/server/enquiries.js';
import { stoppingFaults } from '#lib/server/faults.js';
import { todayIso } from '#lib/server/db.js';
import { withoutGuardian } from '#lib/server/minors.js';
import { recapDays } from '#lib/server/recap.js';
import { sundayTeam } from '#lib/server/thanks.js';
import { countNewFeedback } from '#lib/server/feedback.js';
import { requireCan } from '#lib/server/guards.js';
import { queuePush } from '#lib/server/push-run.js';
import { askToCover, withdrawRequest } from '#lib/server/requests.js';
import { acceptOffer, offersForAdmin } from '#lib/server/slot-offers.js';
import { overviewOnce } from '#lib/server/rail.js';
import { approveSwap, refuseSwap, swapsForAdmin } from '#lib/server/swaps.js';
import { requestPull } from '#lib/server/sync.js';
import { repeatedMisses } from '#lib/server/search/loop.js';
import { signOffsWaiting } from '#lib/server/training-paths.js';
import { coordinatorWeek } from '#lib/server/coordinator-week.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	if (!can(locals.roles, 'rota.read')) {
		if (can(locals.roles, 'guides.edit')) redirect(303, '/admin/wiki');
		if (can(locals.roles, 'staff.overview')) redirect(303, '/admin/staff');
		if (can(locals.roles, 'report.read')) redirect(303, '/admin/report');
		if (can(locals.roles, 'worship.enter')) redirect(303, '/worship');
		if (can(locals.roles, 'worship.guides')) redirect(303, '/admin/wiki');
	}
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const today = todayIso();
	const [overview, waiting, offers, signOffs, feedback, faults, backup, misses, noGuardian, swaps] =
		await Promise.all([
			overviewOnce(locals, env.DB, today),
			// "Try a Sunday" sign-ups nobody has answered yet (rota.read, checked above).
			listEnquiries(env.DB, { status: 'new', limit: 20 }),
			// "I can do this" offers from My Sundays (rota.read, checked above). Nobody was emailed.
			offersForAdmin(env.DB, today),
			// For the queue: only someone who may sign off is asked to (rota.edit).
			can(locals.roles, 'rota.edit') ? signOffsWaiting(env.DB) : [],
			// New feedback about the hub, for those who sort it.
			can(locals.roles, 'feedback.triage') ? countNewFeedback(env.DB) : 0,
			// New faults that are stopping someone (faults.manage).
			can(locals.roles, 'faults.manage') ? stoppingFaults(env.DB) : [],
			// For the "Backup" lamp (rota.read, checked above).
			backupStatus(env.DB),
			// Searches several people made and found nothing for (search.manage).
			can(locals.roles, 'search.manage') ? repeatedMisses(env.DB, today) : [],
			// Under-18s with no guardian contact (minors.read).
			can(locals.roles, 'minors.read') ? withoutGuardian(env.DB, today) : [],
			// Agreed swaps waiting for approval (swaps.approve).
			can(locals.roles, 'swaps.approve') ? swapsForAdmin(env.DB, today) : []
		]);
	const enquiries = waiting.map((e) => ({
		id: String(e.id),
		name: e.name,
		contact: e.contact,
		job: ENQUIRY_JOB_WORDS[e.job] ?? e.job,
		when: e.createdAt,
		// Did the email to the three coordinators go? null = it was never tried.
		emailed: e.notify
	}));
	// The Sunday just served (or today's), for "Thank the team" and its recap.
	const [servedDay] = can(locals.roles, 'thanks.give') ? await recapDays(env.DB, today, 1) : [];
	const served = servedDay ? { date: servedDay, team: await sundayTeam(env.DB, servedDay) } : null;
	return {
		// "Your first week as a coordinator" (null once done or put away).
		week: await coordinatorWeek(env.DB, personKey(locals), locals.rota ?? '').catch(() => null),
		served,
		...overview,
		enquiries,
		offers,
		signOffs,
		feedback,
		faults,
		misses,
		backup,
		noGuardian,
		swaps,
		canEdit: can(locals.roles, 'rota.edit')
	};
};

const field = (f: FormData, k: string) => String(f.get(k) ?? '');
const editDeps = (rota: string) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
});

export const actions: Actions = {
	// The one action that writes a swap to the Sheet: two setSlot calls with `expected`.
	approveSwap: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'swaps.approve', url);
		const id = String((await request.formData()).get('swap') ?? '');
		const r = await approveSwap(editDeps(rota), rota, id, todayIso());
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	refuseSwap: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'swaps.approve', url);
		const id = String((await request.formData()).get('swap') ?? '');
		const r = await refuseSwap(env.DB, rota, id);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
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
	// "Ask Jordan": an in-app request on Jordan's My Sundays. Nobody is emailed.
	ask: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const f = await request.formData();
		const today = todayIso();
		const serviceId = field(f, 'id');
		const slot = field(f, 'slot');
		const r = await askToCover(
			env.DB,
			rota,
			{
				serviceId,
				slot,
				asked: field(f, 'person'),
				candidates: await askableFor(env.DB, today, serviceId, slot)
			},
			today
		);
		const key = `${serviceId}:${slot}`;
		if (r.ok) queuePush([r.request.asked]);
		return r.ok ? { key, message: r.message } : fail(409, { key, message: r.message });
	},
	withdraw: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const f = await request.formData();
		const r = await withdrawRequest(env.DB, rota, field(f, 'request'));
		const key = field(f, 'key');
		return r.ok ? { key, message: r.message } : fail(409, { key, message: r.message });
	},
	// The volunteer said someone already agreed: put them in straight away (setSlot with
	// expected '', so a slot filled meanwhile is refused, never overwritten).
	fillNow: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const f = await request.formData();
		const r = await fillOpenSlot(editDeps(rota), rota, {
			id: field(f, 'id'),
			slot: field(f, 'slot'),
			person: field(f, 'person')
		});
		const key = `${field(f, 'id')}:${field(f, 'slot')}`;
		if (!r.ok) return fail(r.status, { key, message: r.message });
		return { key, message: `${field(f, 'person')} is on the rota for it now.` };
	},
	// A volunteer's "I can do this": the same fill (setSlot, expected ''), then the offer is
	// marked accepted. A slot filled meanwhile is refused and the offer goes stale.
	acceptOffer: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const offer = field(await request.formData(), 'offer');
		const r = await acceptOffer(editDeps(rota), rota, offer, todayIso());
		const key = `offer:${offer}`;
		return r.ok ? { key, message: r.message } : fail(r.status, { key, message: r.message });
	}
};
