// The band desk's Schedule (docs/REFERENCE.md "Worship band rota", docs/DESIGN.md "Band desk"): the
// next eight Sundays, each service seat by seat. Reading needs `band.read` (a worship lead, the AV
// leaders, admins); every change needs `band.manage` (a worship lead or an admin), checked again in
// each action. Dark behind the hub setting `bandRota` (off: 404). A warning never blocks a save.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { isServiceKind, parseServiceKey, serviceWarnings } from '#lib/band.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { covers } from '#lib/away-dates.js';
import { awayWhy, readsBandReasons } from '#lib/server/away-reasons.js';
import { liveAway } from '#lib/server/away-store.js';
import {
	bandAddable,
	bandNewcomers,
	resolveBandPerson,
	setBandMember,
	ensureBandServices,
	listBandPeople,
	listBandServices,
	bandSeatStates,
	seatsForShort,
	listPositions,
	memberMax,
	rosterMaxes,
	setBandService,
	setBandSlot
} from '#lib/server/band-rota.js';
import { bandBy, requireBand } from '#lib/server/band-route.js';
import { seatNotes, type SeatNote } from '#lib/server/band-member.js';
import { personKey } from '#lib/server/person-key.js';
import { recordInfo, toldFor } from '#lib/server/recorded-answers.js';
import { runAddPerson } from '#lib/server/roster-setup.js';
import { requestPull } from '#lib/server/sync.js';
import { sheetByFor } from '#lib/server/sheet-by.js';
import { NO_SHEET_BY } from '#lib/server/admin-route.js';
import { bandShort, guestNames } from '#lib/server/band-names.js';
import { isGuestKey } from '#lib/worship-access.js';
import type { Actions, PageServerLoad } from './$types';

const BAND_WEEKS = 8;

// The opaque keys the picker posts are salted with a server secret (like the People page).
const salt = () => env.BETTER_AUTH_SECRET ?? '';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	const w = await requireBand(locals, url, 'band.read');
	depends('band:data');
	const today = todayIso();
	const until = addDays(today, BAND_WEEKS * 7 - 1);
	const canManage = can(locals.roles, 'band.manage');
	/** A special service is added in Rota setup, by any team's leader. */
	const canAddSpecial = can(locals.roles, 'services.edit');
	// Opening the desk is what makes the services and seats (from the usual band), once.
	if (canManage) await ensureBandServices(env.DB, today, until, bandBy(w));
	const [services, positions, band, roster, away, addable] = await Promise.all([
		listBandServices(env.DB, today, until),
		listPositions(env.DB),
		// Skills and the monthly limit feed the pick list and its warnings: managers only.
		canManage ? listBandPeople(env.DB, { withContact: false }) : null,
		canManage ? rosterMaxes(env.DB) : new Map<string, string>(),
		canManage ? liveAway(env.DB, { from: today, to: until }) : [],
		// Worship team people not on the band yet: picking one for a seat adds them (`slot`).
		canManage ? bandAddable(env.DB, salt()).catch(() => []) : []
	]);
	const members = (band?.members ?? []).map((m) => ({
		rota: m.rota,
		max: memberMax(m, { maxPerMonth: roster.get(m.rota) ?? '' }),
		skills: m.skills
	}));
	const mine = new Set(members.map((m) => m.rota));
	// Each filled seat's answer (yes, not answered, can't make it): everyone who opens the desk
	// sees the same marks the worship leader is told about (flow audit package 5, Worship 4).
	const states = await bandSeatStates(env.DB, services).catch(
		() => ({}) as Awaited<ReturnType<typeof bandSeatStates>>
	);
	// What came with an answer (the reason, who they thought of, who wrote it down): the people who
	// plan the band only, never the AV leaders who may read this desk.
	const [notes, told] = canManage
		? await Promise.all([seatNotes(env.DB, services), toldFor(env.DB)])
		: [{} as Record<string, SeatNote>, null];
	const me = personKey(locals);
	// A worship person off the Roster has no Roster name: first name and last initial from their sign-in.
	const guests = [
		...new Set([...services.flatMap((s) => s.seats.map((x) => x.person)), ...mine])
	].filter(isGuestKey);
	const names = await guestNames(env.DB, guests);
	// Why the band's people are away, by date, for the worship leaders.
	const why = await awayWhy(
		env.DB,
		readsBandReasons(locals.roles),
		[...new Set(services.map((s) => s.date))].map((date) => ({
			id: date,
			date,
			away: [
				...new Set(away.filter((a) => mine.has(a.person) && covers(a, date)).map((a) => a.person))
			]
		})),
		today
	);
	const labels = Object.fromEntries(guests.map((g) => [g, bandShort(names, g)]));
	return {
		canAddSpecial,
		today,
		canManage,
		labels,
		positions,
		members,
		addable,
		// Only a band member's away dates, and only to the people who plan the band.
		away: away
			.filter((a) => mine.has(a.person))
			.map((a) => ({ person: a.person, kind: a.kind, from: a.from, to: a.to, week: a.week })),
		awayWhy: why,
		services: services.map((s) => ({
			...s,
			seats: s.seats.map((x) => ({
				...x,
				state: x.person ? (states[`${s.key}|${x.positionId}|${x.seat}`] ?? 'not-yet') : null,
				record:
					x.person && told
						? recordInfo(
								notes[`${s.key}|${x.positionId}|${x.seat}`],
								told(['band']),
								x.person === me
							)
						: undefined
			})),
			// "Short:" counts a "can't make it" as an open seat.
			warnings: s.needed ? serviceWarnings(seatsForShort(s, states), positions) : []
		}))
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const num = (f: FormData, k: string) => Number.parseInt(text(f, k), 10);
const STALE = 'Someone changed that just now. The page shows what is there now.';

export const actions: Actions = {
	// A seat: pick a person or leave it open. `expected` is who the page showed; Undo is the same
	// write the other way round (`undo` set), so it too refuses if the seat moved on.
	slot: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const serviceKey = text(f, 'serviceKey');
		const positionId = text(f, 'positionId');
		const seat = num(f, 'seat');
		if (!parseServiceKey(serviceKey) || !positionId || !(seat >= 1))
			return fail(400, { message: 'That seat is not there.' });
		let person = text(f, 'person');
		const expected = text(f, 'expected');
		// A worship team person not on the band yet is put on it by the pick (the same guarded write
		// People's Add makes), so a seat can be given to anyone on the worship team.
		if (person && (await bandAddable(env.DB, salt())).some((a) => a.key === person)) {
			const newcomer = (await bandNewcomers(env.DB, salt())).find((n) => n.key === person);
			let rota = '';
			let rosterAccepted = false;
			if (newcomer) {
				// Never signed in and not on the Roster: the Roster add comes first (Not on rota).
				const sheetBy = await sheetByFor(env.DB, w.rota);
				if (!sheetBy) return fail(409, { message: NO_SHEET_BY });
				const form = new FormData();
				form.set('name', newcomer.name || newcomer.label);
				form.set('email', newcomer.email);
				const r = await runAddPerson(form, sheetBy, {
					env,
					db: env.DB,
					refresh: () => requestPull(env, true, w.rota ?? undefined)
				});
				if (!r.ok) return fail(r.status, { message: r.message });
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
			if (!m?.ok) return fail(409, { message: STALE });
			person = rota;
		}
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
			return fail(409, { message: STALE });
		}
		return {
			message: f.has('undo') ? 'Put back as it was.' : person ? 'Saved.' : 'Seat left open.',
			// What Undo needs: the same seat, with who it held and who holds it now.
			undo: f.has('undo')
				? null
				: { serviceKey, positionId, seat, person: expected, expected: person }
		};
	},
	// Whether the band is needed for a service, in one tap (guarded on the version the page saw).
	needed: async ({ request, locals, url }) => {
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
		if (!r.ok) return fail(409, { message: STALE });
		return { message: on ? 'The band is needed for that service.' : 'No band for that service.' };
	},
	// Call time, rehearsal words and notes, and whether the band is needed.
	details: async ({ request, locals, url }) => {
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
		if (!r.ok) return fail(409, { message: STALE });
		return { message: 'Saved.' };
	}
} satisfies Actions;
