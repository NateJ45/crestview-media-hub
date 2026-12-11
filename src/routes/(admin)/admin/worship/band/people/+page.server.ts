// The band desk's People (docs/REFERENCE.md "Worship band rota"): who is on the band, what each
// person plays or sings and how well, their band answers, adding someone and taking someone off.
// `band.people` (a worship lead, an admin) on every load and action; dark behind `bandRota`.
// A worship lead can only add people to the band (never on the AV rota) and only change band
// fields: a new person goes to the Roster as "Not on rota", then carries the band flag; nothing
// here edits an AV cell, a phone or the Roster notes.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { isSkillLevel, type SkillLevel } from '#lib/band.js';
import {
	bandGuestPicks,
	listBandPeople,
	listPositions,
	resolveBandPerson,
	setBandMember,
	setBandPrefs,
	setBandSkill
} from '#lib/server/band-rota.js';
import { bandBy, requireBand } from '#lib/server/band-route.js';
import { personKeyOf } from '#lib/server/teams-screen.js';
import { requestPull } from '#lib/server/sync.js';
import { sheetByFor } from '#lib/server/sheet-by.js';
import { NO_SHEET_BY } from '#lib/server/admin-route.js';
import { runAddPerson } from '#lib/server/roster-setup.js';
import type { Actions, PageServerLoad } from './$types';

// The opaque keys the picker posts are salted with a server secret (like the choir list).
const salt = () => env.BETTER_AUTH_SECRET ?? '';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	await requireBand(locals, url, 'band.people');
	depends('band:data');
	const [band, positions, guestPicks] = await Promise.all([
		listBandPeople(env.DB, { withContact: true }),
		listPositions(env.DB),
		bandGuestPicks(env.DB, salt())
	]);
	// A guest's sign-in id never reaches the page: their forms post the opaque key instead.
	const members = await Promise.all(
		band.members.map(async (m) => (m.guest ? { ...m, rota: await personKeyOf(salt(), m.rota) } : m))
	);
	return { ...band, members, positions, guestPicks };
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const STALE = 'Someone changed that just now. The page shows what is there now.';

export const actions: Actions = {
	// Put someone already on the Roster on the band.
	add: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.people');
		const f = await request.formData();
		// A Roster name as typed, or the opaque key of a signed-in worship person off the Roster.
		const posted = text(f, 'guest') || text(f, 'rota');
		const rota = await resolveBandPerson(env.DB, salt(), posted);
		if (!rota) return fail(400, { message: 'Pick a name from the list.' });
		const r = await setBandMember(env.DB, { rota, on: true, expected: false, by: bandBy(w) });
		if (!r.ok)
			return fail(r.reason === 'stale' ? 409 : 400, {
				message:
					r.reason === 'not-roster'
						? 'That person is not on the Roster.'
						: 'They are on the band already.'
			});
		return { message: 'They are on the band. Pick what they play below.' };
	},
	// Someone new: a Roster row ("Not on rota", so never on the AV rota), then the band flag.
	invite: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.people');
		const f = await request.formData();
		const by = bandBy(w);
		const sheetBy = await sheetByFor(env.DB, w.rota);
		if (!sheetBy) return fail(409, { message: NO_SHEET_BY });
		const form = new FormData();
		form.set('name', text(f, 'name'));
		form.set('email', text(f, 'email'));
		// Never `onRota`: a band person is not on the AV rota unless the AV leaders put them there.
		const r = await runAddPerson(form, sheetBy, {
			env,
			db: env.DB,
			refresh: () => requestPull(env, true, w.rota ?? undefined)
		});
		if (!r.ok) return fail(r.status, { message: r.message, field: r.field });
		const rota = r.rota ?? '';
		const m = await setBandMember(env.DB, {
			rota,
			on: true,
			expected: false,
			by,
			rosterAccepted: true
		});
		if (!m.ok) return fail(409, { message: STALE });
		return {
			message: `${rota} is on the Roster and on the band. They can sign in with that email.`
		};
	},
	// One position's level for one person, saved on the pick (guarded on the level the page saw).
	skill: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.people');
		const f = await request.formData();
		const rota = await resolveBandPerson(env.DB, salt(), text(f, 'rota'));
		const now = text(f, 'level');
		const was = text(f, 'expected');
		if ((now !== '' && !isSkillLevel(now)) || (was !== '' && !isSkillLevel(was)))
			return fail(400, { message: 'That is not a level.' });
		const r = await setBandSkill(env.DB, {
			rota,
			positionId: text(f, 'positionId'),
			level: now === '' ? null : (now as SkillLevel),
			expected: was === '' ? null : (was as SkillLevel),
			by: bandBy(w)
		});
		if (!r.ok)
			return fail(r.reason === 'stale' ? 409 : 400, {
				message: r.reason === 'stale' ? STALE : 'That person or position is not there.'
			});
		return { message: 'Saved.' };
	},
	// Most a month, services and the note, saved on the change (and put back by Undo).
	prefs: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.people');
		const f = await request.formData();
		const rota = await resolveBandPerson(env.DB, salt(), text(f, 'rota'));
		const r = await setBandPrefs(env.DB, {
			rota,
			maxPerMonth: text(f, 'maxPerMonth'),
			services: text(f, 'services'),
			note: text(f, 'note'),
			by: bandBy(w)
		});
		if (!r.ok)
			return fail(400, {
				message:
					r.reason === 'not-member'
						? 'That person is not on the band.'
						: 'Most a month is 1 to 9, and services are words only.'
			});
		return { message: 'Saved.' };
	},
	// Take someone off the band: archived, never deleted. Adding them again brings it all back.
	remove: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.people');
		const rota = await resolveBandPerson(env.DB, salt(), text(await request.formData(), 'rota'));
		const r = await setBandMember(env.DB, { rota, on: false, expected: true, by: bandBy(w) });
		if (!r.ok) return fail(409, { message: STALE });
		return { message: 'They are off the band. Add them again any time.' };
	}
} satisfies Actions;
