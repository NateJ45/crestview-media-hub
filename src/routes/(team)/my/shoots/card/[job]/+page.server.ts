// A field card (docs/REFERENCE.md "Field cards", DESIGN.md "Field cards"): the Photo or Video recipe card,
// read with 'shoots.read'. Opened from a claimed shoot (`?shoot=<id>`) the before and after
// lists keep the person's ticks for that shoot; from anywhere else they are a plain list.
// Layout guards do not cover form actions, so the tick action checks 'shoots.read' again and
// the claim is checked on the server (`setTick`). The person is ALWAYS locals.rota.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import {
	TICK_WORDS,
	getFieldCard,
	myTicks,
	setTick,
	shootSituations,
	tickShoot
} from '#lib/server/field-cards.js';
import { FIELD_CARD_TITLES, isFieldCardJob, readyCard } from '#lib/field-cards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	const { rota } = requireCan(locals, 'shoots.read', url);
	if (!isFieldCardJob(params.job)) error(404, 'There is no field card for that job.');
	const job = params.job;
	const card = await getFieldCard(env.DB, job);
	// Only people on the rota hold spots: a guest's typed name must never match a claim.
	const person = can(locals.roles, 'team.enter') ? rota : '';
	const shootId = url.searchParams.get('shoot') ?? '';
	const shoot = await tickShoot(env.DB, person, shootId, job);
	const openFirst = shoot ? await shootSituations(env.DB, shoot.id) : [];
	return {
		title: FIELD_CARD_TITLES[job],
		openFirst,
		card: readyCard(card),
		shoot,
		ticks: shoot ? await myTicks(env.DB, person, shoot.id, job) : [],
		canEdit: can(locals.roles, 'fieldcards.edit')
	};
};

export const actions: Actions = {
	/** Tick or untick one before or after line for a shoot the person has claimed. */
	tick: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'shoots.read', url);
		if (!can(locals.roles, 'team.enter') || !isFieldCardJob(params.job))
			return fail(403, { message: TICK_WORDS['no-claim'] });
		const f = await request.formData();
		const item = String(f.get('item') ?? '');
		const on = f.get('on') === '1';
		const card = await getFieldCard(env.DB, params.job);
		const r = await setTick(env.DB, rota, String(f.get('shoot') ?? ''), card, item, on);
		if (!r.ok) return fail(400, { message: TICK_WORDS[r.problem], item });
		return { ticked: item, on };
	}
};
