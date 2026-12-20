// The band's People desk (docs/REFERENCE.md "Worship band rota"): who is on the band, what each
// person plays or sings and how well, their band answers, adding someone and taking someone off.
// It was /admin/worship/band/people; the screen is now the Band view of /my/team/people
// (`BandPeopleDesk`), and the old address forwards there and still exports `bandPeopleActions`,
// because a tab left open on the old build posts to it. `band.people` (a worship lead, an admin) on
// every read and write, dark behind `bandRota`. A worship lead can only add people to the band
// (never on the AV rota) and only change band fields: a new person goes to the Roster as "Not on
// rota", then carries the band flag; nothing here edits an AV cell, a phone or the Roster notes.
import { env } from 'cloudflare:workers';
import { fail, type Actions } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { isSkillLevel, type SkillLevel } from '#lib/band.js';
import {
	bandGuestPicks,
	bandOn,
	listBandPeople,
	listPositions,
	resolveBandPerson,
	setBandMember,
	setBandPrefs,
	setBandSkill
} from '#lib/server/band-rota.js';
import { bandBy, requireBand } from '#lib/server/band-route.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { personKeyOf } from '#lib/server/teams-screen.js';
import { requestPull } from '#lib/server/sync.js';
import { sheetByFor } from '#lib/server/sheet-by.js';
import { NO_SHEET_BY } from '#lib/server/admin-route.js';
import { runAddPerson } from '#lib/server/roster-setup.js';

// The opaque keys the picker posts are salted with a server secret (like the choir list).
const salt = () => env.BETTER_AUTH_SECRET ?? '';

/**
 * The band's people for someone with `band.people`, else null (left out of the page's data on the
 * server). Also null while the band rota is switched off, so the page gives no sign of the band.
 * The old page's data, unchanged: a guest's sign-in id never reaches the page, their forms post the
 * opaque key instead.
 */
export async function bandPeopleDesk(locals: App.Locals) {
	if (!can(locals.roles, 'band.people')) return null;
	if (!bandOn(await getHubSettings(env.DB))) return null;
	const [band, positions, guestPicks] = await Promise.all([
		listBandPeople(env.DB, { withContact: true }),
		listPositions(env.DB),
		bandGuestPicks(env.DB, salt())
	]);
	const members = await Promise.all(
		band.members.map(async (m) => (m.guest ? { ...m, rota: await personKeyOf(salt(), m.rota) } : m))
	);
	return { ...band, members, positions, guestPicks };
}

export type BandPeopleDesk = NonNullable<Awaited<ReturnType<typeof bandPeopleDesk>>>;

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const STALE = 'Someone changed that just now. The page shows what is there now.';

type Event = Parameters<Actions[string]>[0];

const add = async ({ request, locals, url }: Event) => {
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
};

// Someone new: a Roster row ("Not on rota", so never on the AV rota), then the band flag.
const invite = async ({ request, locals, url }: Event) => {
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
	return { message: `${rota} is on the Roster and on the band. They can sign in with that email.` };
};

// One position's level for one person, saved on the pick (guarded on the level the page saw).
const skill = async ({ request, locals, url }: Event) => {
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
};

// Most a month, services and the note, saved on the change (and put back by Undo).
const prefs = async ({ request, locals, url }: Event) => {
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
};

// Take someone off the band: archived, never deleted. Adding them again brings it all back.
const remove = async ({ request, locals, url }: Event) => {
	const w = await requireBand(locals, url, 'band.people');
	const rota = await resolveBandPerson(env.DB, salt(), text(await request.formData(), 'rota'));
	const r = await setBandMember(env.DB, { rota, on: false, expected: true, by: bandBy(w) });
	if (!r.ok) return fail(409, { message: STALE });
	return { message: 'They are off the band. Add them again any time.' };
};

/** The old address's action names, for /admin/worship/band/people (a tab left open posts there). */
export const bandPeopleActions = { add, invite, skill, prefs, remove } satisfies Actions;

/** The names on /my/team/people, where a page holds several desks' actions (distinct names). */
export const bandPeopleNewActions = {
	bandAdd: add,
	bandInvite: invite,
	bandSkill: skill,
	bandPrefs: prefs,
	bandRemove: remove
} satisfies Actions;
