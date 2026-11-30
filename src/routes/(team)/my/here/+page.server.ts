// "I'm here" (docs/SWITCH.md): the page the booth QR code opens, and the two actions the cards
// post to. With ARRIVALS unset every route here is a plain 404. A GET only READS (the QR code
// is just a link); recording needs the POST below, from the signed-in person: always
// `locals.rota`, never a form field.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { checkIn, hereState, requireArrivalsOn, undoCheckIn } from '#lib/server/arrivals.js';
import { requireRole } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireArrivalsOn(env);
	const { rota } = requireRole(locals, 'volunteer', url);
	return {
		here: await hereState(env.DB, rota),
		viaQr: url.searchParams.get('from') === 'qr'
	};
};

export const actions: Actions = {
	checkin: async ({ locals, request, url }) => {
		requireArrivalsOn(env);
		const { rota } = requireRole(locals, 'volunteer', url);
		const source = (await request.formData()).get('source') === 'qr' ? 'qr' : 'button';
		const r = await checkIn(env.DB, rota, new Date(), source);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	undo: async ({ locals, url }) => {
		requireArrivalsOn(env);
		const { rota } = requireRole(locals, 'volunteer', url);
		const r = await undoCheckIn(env.DB, rota, new Date());
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	}
};
