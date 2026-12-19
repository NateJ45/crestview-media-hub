// My Sundays (docs/REFERENCE.md "Worship band rota", step 3): the person's own band seats with
// "I'll be there", "I can't make it" (and who could cover), open seats to offer for, and swaps. The
// person is always `bandWho(locals)`. Leaders (`band.manage`) answer offers and swaps from here too.
// Dark behind `bandRota`; every load AND action goes through `requireBand`.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { parseServiceKey } from '#lib/band.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { answerRehearsal } from '#lib/server/band-rehearsal.js';
import { listPositions } from '#lib/server/band-rota.js';
import {
	askBandSwap,
	coverList,
	decideBandSwap,
	leaderInbox,
	mySundays,
	mySwaps,
	openSeatsFor,
	setBandConfirm,
	setBandDecline,
	setBandOffer,
	swapChoices,
	withdrawBandSwap
} from '#lib/server/band-member.js';
import { bandBy, requireBand, bandWho } from '#lib/server/band-route.js';
import { saidSo, sayAll } from '#lib/cant-words.js';
import { askedBefore, pickNote, pickedCover } from '#lib/server/worship-cover.js';
import type { Actions, PageServerLoad } from './$types';

const WEEKS = 8;
const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const num = (f: FormData, k: string) => Number.parseInt(text(f, k), 10);

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	await requireBand(locals, url, 'band.read');
	depends('band:data');
	const today = todayIso();
	const to = addDays(today, WEEKS * 7 - 1);
	const rota = bandWho(locals);
	const [positions, seats, open, swaps] = await Promise.all([
		listPositions(env.DB),
		rota ? mySundays(env.DB, rota, today, to) : [],
		rota ? openSeatsFor(env.DB, rota, today, to) : [],
		rota ? mySwaps(env.DB, rota) : []
	]);
	const [cover, swapOptions] = await Promise.all([
		Promise.all(seats.map((s) => coverList(env.DB, s.serviceKey, s.positionId, rota))),
		Promise.all(seats.map((s) => swapChoices(env.DB, rota, s.slotId, today, to)))
	]);
	return {
		today,
		onRota: !!rota,
		positions: positions.map((p) => ({ id: p.id, name: p.name })),
		seats: seats.map((s, i) => ({ ...s, cover: cover[i], swapOptions: swapOptions[i] })),
		open,
		swaps,
		inbox: can(locals.roles, 'band.manage') ? await leaderInbox(env.DB, today) : null
	};
};

const GONE = 'That seat is not yours any more. The page shows what is there now.';

export const actions: Actions = {
	// The person's own answer for a service's rehearsal ('clear' takes it back).
	rehearsal: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const a = text(f, 'answer');
		const ok = await answerRehearsal(env.DB, {
			rota: bandWho(locals),
			serviceKey: text(f, 'serviceKey'),
			answer: a === 'yes' || a === 'no' ? a : null
		});
		if (!ok) return fail(409, { message: 'There is no rehearsal on a service you are on.' });
		return {
			message: a === 'yes' ? 'Thanks, see you there.' : a === 'no' ? 'Noted.' : 'Taken back.'
		};
	},
	confirm: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const key = text(f, 'serviceKey');
		if (!parseServiceKey(key)) return fail(400, { message: 'That service is not there.' });
		const on = text(f, 'on') !== 'no';
		const ask = { kind: 'band', serviceKey: key } as const;
		const asked = on ? await askedBefore(env.DB, bandWho(locals), ask) : '';
		const r = await setBandConfirm(env.DB, { rota: bandWho(locals), serviceKey: key, on });
		if (!r.ok) return fail(409, { message: GONE });
		return {
			message: sayAll(on ? 'Thanks, you are down as there.' : 'Taken back.', asked),
			...(asked ? { picks: asked } : {})
		};
	},
	decline: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const key = text(f, 'serviceKey');
		if (!parseServiceKey(key)) return fail(400, { message: 'That service is not there.' });
		const on = text(f, 'on') !== 'no';
		const ask = { kind: 'band', serviceKey: key } as const;
		const picked = on ? await pickedCover(env.DB, bandWho(locals), ask, text(f, 'suggest')) : null;
		const asked = on ? '' : await askedBefore(env.DB, bandWho(locals), ask);
		const r = await setBandDecline(env.DB, {
			rota: bandWho(locals),
			serviceKey: key,
			on,
			reason: text(f, 'reason'),
			suggested: picked && picked !== 'gone' ? picked.person : undefined,
			told: saidSo(f)
		});
		if (!r.ok) return fail(409, { message: GONE });
		if (!on) return { message: sayAll('Good, you are back on.', asked), picks: asked };
		const picks = await pickNote(env.DB, bandWho(locals), ask, picked, saidSo(f));
		return {
			message: sayAll('Thanks for telling us. The worship leaders will find cover.', picks),
			picks
		};
	},
	offer: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const on = text(f, 'on') !== 'no';
		const r = await setBandOffer(env.DB, { rota: bandWho(locals), slotId: num(f, 'slotId'), on });
		if (!r.ok) return fail(409, { message: 'That seat is not open any more.' });
		return { message: on ? 'Thanks. The worship leader can see you can do this.' : 'Withdrawn.' };
	},
	swap: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const r = await askBandSwap(env.DB, {
			rota: bandWho(locals),
			slotId: num(f, 'slotId'),
			withSlotId: num(f, 'withSlotId')
		});
		if (!r.ok) return fail(409, { message: 'That swap cannot be asked for now.' });
		return { message: 'Asked. Nothing changes until the worship leader says yes.' };
	},
	unswap: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		await withdrawBandSwap(env.DB, bandWho(locals), num(f, 'id'));
		return { message: 'Swap withdrawn.' };
	},
	// Leaders answer a swap here; offers and declines are settled on the Schedule desk.
	decide: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const r = await decideBandSwap(env.DB, {
			id: num(f, 'id'),
			approve: text(f, 'answer') === 'yes',
			by: bandBy(w)
		});
		if (!r.ok)
			return fail(409, { message: 'That swap has changed. The page shows what is there now.' });
		return { message: text(f, 'answer') === 'yes' ? 'Swapped.' : 'Kept as it is.' };
	}
} satisfies Actions;
