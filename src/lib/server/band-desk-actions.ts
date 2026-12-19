// The band desk's writes (docs/REFERENCE.md "Worship band rota"), shared by the service page (the
// band section of Times, and a seat picked in its panel or in Many weeks) and the old desk address
// (/admin/worship/band, which now forwards but keeps these actions for a tab left open). Every change
// needs `band.manage`, checked again here, and the hub setting `bandRota` (off: 404). A write is one
// guarded call into band-rota.ts on the version the page saw; a warning never blocks a save. This file
// names no band table: band-rota.ts is the only writer.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { isServiceKind, parseServiceKey } from '#lib/band.js';
import {
	bandAddable,
	bandNewcomers,
	resolveBandPerson,
	setBandMember,
	setBandService,
	setBandSlot
} from './band-rota.js';
import { bandBy, requireBand } from './band-route.js';
import { NO_SHEET_BY } from './admin-route.js';
import { runAddPerson } from './roster-setup.js';
import { sheetByFor } from './sheet-by.js';
import { requestPull } from './sync.js';

type Event = { request: Request; locals: App.Locals; url: URL };

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const num = (f: FormData, k: string) => Number.parseInt(text(f, k), 10);
export const BAND_STALE = 'Someone changed that just now. The page shows what is there now.';

// The opaque keys the picker posts are salted with a server secret (like the People page).
const salt = () => env.BETTER_AUTH_SECRET ?? '';

type Who = { rota: string | null; user: { name?: string | null } };

/**
 * A worship team person not on the band yet is put on it by the pick (the same guarded write
 * People's Add makes), so a seat can be given to anyone on the worship team. A person already on the
 * band, or no person at all (a seat left open), comes back as posted. Never blocks on a warning.
 */
export async function takeOnNewcomer(
	w: Who,
	posted: string
): Promise<{ ok: true; person: string } | { ok: false; status: number; message: string }> {
	const person = posted.trim();
	if (!person || !(await bandAddable(env.DB, salt())).some((a) => a.key === person))
		return { ok: true, person };
	const newcomer = (await bandNewcomers(env.DB, salt())).find((n) => n.key === person);
	let rota = '';
	let rosterAccepted = false;
	if (newcomer) {
		// Never signed in and not on the Roster: the Roster add comes first (Not on rota).
		const sheetBy = await sheetByFor(env.DB, w.rota);
		if (!sheetBy) return { ok: false, status: 409, message: NO_SHEET_BY };
		const form = new FormData();
		form.set('name', newcomer.name || newcomer.label);
		form.set('email', newcomer.email);
		const r = await runAddPerson(form, sheetBy, {
			env,
			db: env.DB,
			refresh: () => requestPull(env, true, w.rota ?? '')
		});
		if (!r.ok) return { ok: false, status: r.status, message: r.message };
		rota = r.rota ?? '';
		rosterAccepted = true;
	} else rota = await resolveBandPerson(env.DB, salt(), person);
	const m = rota
		? await setBandMember(env.DB, {
				rota,
				on: true,
				expected: false,
				by: bandBy(w),
				rosterAccepted
			})
		: null;
	if (!m?.ok) return { ok: false, status: 409, message: BAND_STALE };
	return { ok: true, person: rota };
}

/** A seat: pick a person or leave it open. `expected` is who the page showed; Undo is the same write the other way (`undo` set). */
async function slot({ request, locals, url }: Event) {
	const w = await requireBand(locals, url, 'band.manage');
	const f = await request.formData();
	const serviceKey = text(f, 'serviceKey');
	const positionId = text(f, 'positionId');
	const seat = num(f, 'seat');
	if (!parseServiceKey(serviceKey) || !positionId || !(seat >= 1))
		return fail(400, { message: 'That seat is not there.' });
	const expected = text(f, 'expected');
	const taken = await takeOnNewcomer(w, text(f, 'person'));
	if (!taken.ok) return fail(taken.status as 400, { message: taken.message });
	const person = taken.person;
	const version = f.has('version') ? num(f, 'version') : undefined;
	const r = await setBandSlot(env.DB, {
		serviceKey,
		positionId,
		seat,
		person,
		expected,
		version: Number.isFinite(version) ? version : undefined,
		by: bandBy(w),
		undo: f.has('undo')
	});
	if (!r.ok) {
		if (r.reason === 'not-member')
			return fail(400, { message: 'That person is not on the band yet. Add them on People.' });
		if (r.reason === 'no-seat') return fail(404, { message: 'That seat is not there any more.' });
		return fail(409, { message: BAND_STALE });
	}
	return {
		message: f.has('undo') ? 'Put back as it was.' : person ? 'Saved.' : 'Seat left open.',
		// What Undo needs: the same seat, with who it held and who holds it now.
		undo: f.has('undo')
			? null
			: { serviceKey, positionId, seat, person: expected, expected: person }
	};
}

/** Whether the band is needed for a service, in one tap (guarded on the version the page saw). */
async function needed({ request, locals, url }: Event) {
	const w = await requireBand(locals, url, 'band.manage');
	const f = await request.formData();
	const key = text(f, 'serviceKey');
	const parsed = parseServiceKey(key);
	if (!parsed || !isServiceKind(parsed.kind))
		return fail(400, { message: 'That service is not there.' });
	const on = text(f, 'needed') === 'yes';
	const r = await setBandService(env.DB, {
		serviceKey: key,
		version: num(f, 'version'),
		needed: on,
		by: bandBy(w)
	});
	if (!r.ok) return fail(409, { message: BAND_STALE });
	return { message: on ? 'The band is needed for that service.' : 'No band for that service.' };
}

/** The old desk's one Save: call time, rehearsal words and notes, and whether the band is needed. */
async function details({ request, locals, url }: Event) {
	const w = await requireBand(locals, url, 'band.manage');
	const f = await request.formData();
	const key = text(f, 'serviceKey');
	if (!parseServiceKey(key)) return fail(400, { message: 'That service is not there.' });
	const r = await setBandService(env.DB, {
		serviceKey: key,
		version: num(f, 'version'),
		needed: f.has('needed'),
		callTime: text(f, 'callTime'),
		rehearsalAt: text(f, 'rehearsalAt'),
		notes: text(f, 'notes'),
		by: bandBy(w)
	});
	if (!r.ok) return fail(409, { message: BAND_STALE });
	return { message: 'Saved.' };
}

/**
 * The service page's own save: the rehearsal words and the notes only, never the call time (the
 * Times tab's "Be there by" has its own) and never whether the band is needed (`bandNeeded`).
 */
async function words({ request, locals, url }: Event) {
	const w = await requireBand(locals, url, 'band.manage');
	const f = await request.formData();
	const key = text(f, 'serviceKey');
	if (!parseServiceKey(key)) return fail(400, { message: 'That service is not there.' });
	const r = await setBandService(env.DB, {
		serviceKey: key,
		version: num(f, 'version'),
		rehearsalAt: text(f, 'rehearsalAt'),
		notes: text(f, 'notes'),
		by: bandBy(w)
	});
	if (!r.ok) return fail(409, { message: BAND_STALE });
	return { message: 'Saved.' };
}

/** What the old desk address still answers to, so a tab left open on the old build keeps working. */
export const bandDeskActions = { slot, needed, details };

/** The service page's band actions (distinct names: the page already has a `needed` of its own). */
export const bandServiceActions = { bandNeeded: needed, bandWords: words };
