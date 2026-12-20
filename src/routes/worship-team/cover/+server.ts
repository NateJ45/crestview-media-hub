// Who could do it instead, for the "I can't make it" form of a band seat or a choir Sunday
// (docs/REFERENCE.md "Band and choir: I can't"): first names behind opaque keys, only for the signed-in
// person's own seat or their own place on the choir. `?serviceKey=` (a service row and its
// service) or `?date=`. Read when the form opens, so nobody's list is in a page's data.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { ACTING_ROLE } from '#lib/capabilities.js';
import type { WorshipAsk } from '#lib/cant-words.js';
import { bandWho, requireBand } from '#lib/server/band-route.js';
import { requireCan } from '#lib/server/guards.js';
import { coverChoices } from '#lib/server/worship-cover.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	const serviceKey = url.searchParams.get('serviceKey') ?? '';
	const date = url.searchParams.get('date') ?? '';
	let ask: WorshipAsk;
	if (serviceKey) {
		await requireBand(locals, url, 'band.read');
		ask = { kind: 'band', serviceKey };
	} else {
		requireCan(locals, 'worship.enter', url);
		ask = { kind: 'choir', date };
	}
	if (locals.actor || locals.roles.includes(ACTING_ROLE)) error(403, 'They answer for themselves.');
	return json(await coverChoices(env.DB, bandWho(locals), ask), {
		headers: { 'cache-control': 'private, no-store' }
	});
};
