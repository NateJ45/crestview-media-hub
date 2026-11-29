// "Offer a swap" (README "Swaps"): trade one of your own upcoming jobs. ?id= picks the Sunday.
// Also where an open offer is taken, and where your swaps are listed and withdrawn. D1 only:
// nothing goes to the Sheet until a coordinator approves, and nobody is emailed. The person is
// always the signed-in one, never a form field.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { todayIso, addDays } from '#lib/server/db.js';
import {
	acceptSwap,
	declineSwap,
	jobName,
	offerSwap,
	offersFor,
	swapPage,
	swapsOf,
	swapSentence,
	withdrawSwap,
	type Outcome
} from '#lib/server/swaps.js';
import { loadMySundays } from '#lib/server/team-sundays.js';
import type { SlotKey } from '#lib/rota-types.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'swaps.use', url);
	depends('rota:data');
	const rota = locals.rota!;
	const today = todayIso();
	const [sundays, offers, mine] = await Promise.all([
		loadMySundays(env.DB, rota, today),
		offersFor(env.DB, rota, today),
		swapsOf(env.DB, rota, new Date(`${addDays(today, -14)}T00:00:00Z`).toISOString())
	]);
	// Your upcoming Sundays with a job: what can be offered.
	const days = [sundays.next, ...sundays.upcoming]
		.filter((c) => !!c && c.jobs.length > 0 && !c.away)
		.map((c) => ({ id: c!.id, date: c!.date, jobs: c!.jobs.map((j) => jobName(j.slot)) }));
	const asked = url.searchParams.get('id') ?? '';
	const id = days.some((d) => d.id === asked) ? asked : (days[0]?.id ?? '');
	const page = id ? await swapPage(env.DB, rota, id, today) : null;
	const named = (w: { serviceId: string; date: string; slot: SlotKey }) => ({
		...w,
		job: jobName(w.slot)
	});
	return {
		days,
		id,
		jobs: (page?.jobs ?? []).map((j) => ({
			...j,
			partners: j.partners.map((p) => ({ ...p, seats: p.seats.map(named) }))
		})),
		offers: offers.map(({ swap, seats }) => ({
			id: swap.id,
			from: swap.person,
			asked: !!swap.asked,
			date: swap.serviceId,
			job: jobName(swap.slot),
			seats: seats.map(named)
		})),
		mine: mine
			// Your own offers, and ones you accepted.
			.filter((s) => s.person === rota || s.taker === rota)
			.map((s) => ({
				id: s.id,
				status: s.status,
				words:
					s.status === 'open'
						? s.asked
							? `You asked ${s.asked} to swap ${jobName(s.slot)}`
							: `You offered ${jobName(s.slot)} to everyone trained`
						: swapSentence(s),
				date: s.serviceId,
				canWithdraw: s.status === 'open' || s.status === 'agreed'
			}))
	};
};

const field = (f: FormData, k: string) => String(f.get(k) ?? '');
/** "2026-12-06|contSound" from a picker button. */
const seat = (v: string) => {
	const [wantServiceId = '', wantSlot = ''] = v.split('|');
	return { wantServiceId, wantSlot };
};
const answer = (r: Outcome) => (r.ok ? { message: r.message } : fail(409, { message: r.message }));

export const actions: Actions = {
	offer: async ({ locals, request, url }) => {
		const { rota } = requireCan(locals, 'swaps.use', url);
		const f = await request.formData();
		const want = field(f, 'want');
		return answer(
			await offerSwap(
				env.DB,
				rota,
				{
					serviceId: field(f, 'id'),
					slot: field(f, 'slot'),
					...(want ? { asked: field(f, 'asked'), ...seat(want) } : {})
				},
				todayIso()
			)
		);
	},
	// Yes or No to a swap asked of you (also the notification's buttons), or taking an open one.
	answer: async ({ locals, request, url }) => {
		const { rota } = requireCan(locals, 'swaps.use', url);
		const f = await request.formData();
		const id = field(f, 'swap');
		if (field(f, 'answer') === 'no') return answer(await declineSwap(env.DB, rota, id));
		const want = field(f, 'want');
		return answer(await acceptSwap(env.DB, rota, id, want ? seat(want) : {}, todayIso()));
	},
	withdraw: async ({ locals, request, url }) => {
		const { rota } = requireCan(locals, 'swaps.use', url);
		return answer(await withdrawSwap(env.DB, rota, field(await request.formData(), 'swap')));
	}
};
