// "I'm here" (docs/SWITCH.md): the page the booth QR code opens, and the two actions the cards
// post to. With ARRIVALS unset every route here is a plain 404. A GET only READS (the QR code
// is just a link); recording needs the POST below, from the signed-in person: always
// `locals.rota`, never a form field.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { hereState, imHere, requireArrivalsOn, undoCheckIn } from '#lib/server/arrivals.js';
import { todayIso } from '#lib/server/db.js';
import { requireRole } from '#lib/server/guards.js';
import { loadMySundays } from '#lib/server/team-sundays.js';
import type { Actions, PageServerLoad } from './$types';
import { placeOn } from '#lib/service-words.js';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireArrivalsOn(env);
	const { rota } = requireRole(locals, 'volunteer', url);
	// The station card reads the same loader as the next-shift card: the person's own jobs today
	// and their checklist count. Read only.
	const [here, mine] = await Promise.all([
		hereState(env.DB, rota),
		loadMySundays(env.DB, rota, todayIso()).catch(() => null)
	]);
	const today = !!here && mine?.next?.date === here.date ? mine.next : null;
	return {
		here,
		viaQr: url.searchParams.get('from') === 'qr',
		first: rota.trim().split(/\s+/)[0] ?? '',
		jobs: (today?.jobs ?? []).map((j) => ({
			slot: j.slot,
			role: j.role,
			service: placeOn(today) ?? j.service,
			time: j.time,
			arrive: j.arrive,
			room: j.room
		})),
		ready: today ? (mine?.ready ?? null) : null,
		// Not on today: the reader's own next Sunday, so the page is never a dead end.
		later:
			!here && mine?.next
				? {
						date: mine.next.date,
						special: mine.next.special,
						note: mine.next.note,
						jobs: mine.next.jobs
					}
				: null
	};
};

export const actions: Actions = {
	checkin: async ({ locals, request, url }) => {
		requireArrivalsOn(env);
		const { rota } = requireRole(locals, 'volunteer', url);
		const source = (await request.formData()).get('source') === 'qr' ? 'qr' : 'button';
		const r = await imHere(env.DB, rota, new Date(), source);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	undo: async ({ locals, url }) => {
		requireArrivalsOn(env);
		const { rota } = requireRole(locals, 'volunteer', url);
		const r = await undoCheckIn(env.DB, rota, new Date());
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	}
};
