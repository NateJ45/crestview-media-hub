// The service page's actions for the signed-in person's own part (docs/SERVICE-PAGE-PLAN.md
// slice 5): "I'll be there" and taking it back, "I can't make it", the rehearsal and choir
// answers, my key, "I've learned the set" and "I'm here". Each calls the function the lead card
// and the band pages already called, so no new write path exists.
//
// The person is ALWAYS the signed-in one (`personKey` for the band and choir, the rota name for
// AV and Creative), never a form field, and the date is read from the thing answered (the
// service row, the band service) rather than trusted from the form. A guardian looking at a
// child's hub answers nothing; a day that has gone answers nothing. The core functions below take
// the database and the person, so the specs run them over the real migrations; `ownActions` only
// reads the form, asks the door (`requireRole`, `requireBand`, `requireCan`) and calls them.
import { env } from 'cloudflare:workers';
import { fail, type Actions } from '@sveltejs/kit';
import { ACTING_ROLE } from '#lib/capabilities.js';
import { saidSo, sayAll } from '#lib/cant-words.js';
import { parseServiceKey } from '#lib/band.js';
import { getService, todayIso } from '../db.js';
import { imHere, requireArrivalsOn } from '../arrivals.js';
import { answerRehearsal } from '../band-rehearsal.js';
import { setBandConfirm, setBandDecline } from '../band-member.js';
import { bandServiceDate } from '../band-rota.js';
import { bandWho, requireBand } from '../band-route.js';
import { setLearned, setSingerKey, setlistServiceKey } from '../band-setlist.js';
import { setChoirSunday } from '../choir.js';
import { confirm, unconfirm } from '../confirmations.js';
import { cantPart, confirmPart, isPartId, rowOf } from '../team-part.js';
import { actingRefusal, requireCan, requireRole } from '../guards.js';
import { answerer } from '../own-place.js';
import { queuePush } from '../push-run.js';
import { cleanSuggestions, coverForPerson } from '../requests.js';
import { avPickNote, type AskEnv } from '../suggested-asks.js';
import { askedBefore, pickNote, pickedCover } from '../worship-cover.js';
import type { SlotKey } from '#lib/rota-types.js';
import { cantMakeIt } from '../team-actions.js';
import { teamDeps } from '../team-env.js';
import type { Deps } from '../team-actions.js';

/** Who is answering: always the signed-in person, never read from a form. */
export interface OwnWho {
	/** Their rota name ('' off the rota). */
	rota: string;
	/** `rota`, or `guest:<sign-in id>` (`personKey`): the key the band and choir hold. */
	person: string;
	/** A guardian looking at a child's hub. */
	acting: boolean;
	/** The guardian's refusal words (the child's first name). */
	actingWords?: string;
}

export type OwnOutcome =
	{ ok: true; message: string } | { ok: false; status: 400 | 403 | 409; message: string };

const refuse = (status: 400 | 403 | 409, message: string): OwnOutcome => ({
	ok: false,
	status,
	message
});

const GONE_DAY = 'That day has already gone, so it can no longer be answered.';
const NOT_THERE = 'That service is not there any more.';

/** A guardian answers nothing for a child, and nobody answers a day that has gone. */
function door(who: OwnWho, date: string | null, today: string): OwnOutcome | null {
	if (who.acting) return refuse(403, who.actingWords ?? actingRefusal(null));
	if (!date) return refuse(409, NOT_THERE);
	if (date < today) return refuse(409, GONE_DAY);
	return null;
}

/** The date of a band service, or null when it is not there. */
const bandDate = (db: D1Database, serviceKey: string) =>
	parseServiceKey(serviceKey) ? bandServiceDate(db, serviceKey) : Promise.resolve(null);

const rotaDate = async (db: D1Database, id: string): Promise<string | null> =>
	(await getService(db, rowOf(id)))?.date.slice(0, 10) ?? null;

/** "I'll be there" (`on`) or taking it back, on the person's own rota row. */
export async function answerRota(
	db: D1Database,
	who: OwnWho,
	i: { id: string; on: boolean },
	today: string
): Promise<OwnOutcome> {
	const refused = who.rota
		? door(who, await rotaDate(db, i.id), today)
		: refuse(403, 'Not on the rota.');
	if (refused) return refused;
	const r = i.on
		? isPartId(i.id)
			? await confirmPart(db, who.rota, i.id, today)
			: await confirm(db, who.rota, i.id, today, 'app')
		: await unconfirm(db, who.rota, i.id);
	return r.ok ? { ok: true, message: r.message } : refuse(409, r.message);
}

/** "I can't make it": the leaders are told to find cover (the same function the old form calls). */
export async function cantMakeRota(
	d: Deps,
	who: OwnWho,
	i: {
		id: string;
		note: string;
		/** Per freed job, a name from the cover list (already checked). */
		suggested?: Partial<Record<SlotKey, string>>;
		/** The form said who would be asked (cant-words.ts `TOLD`). */
		told?: boolean;
	},
	today: string
): Promise<OwnOutcome> {
	const refused = who.rota
		? door(who, await rotaDate(d.db, i.id), today)
		: refuse(403, 'Not on the rota.');
	if (refused) return refused;
	const r = isPartId(i.id)
		? await cantPart(d, who.rota, i.id, today, i.note)
		: await cantMakeIt(d, who.rota, i.id, i.note, today, i.suggested ?? {}, null, i.told);
	return r.ok ? { ok: true, message: r.message } : refuse(409, r.message);
}

/** A band seat: "I'll be there" or "I can't make it" (and taking either back). */
export async function answerSeat(
	db: D1Database,
	who: OwnWho,
	i: {
		serviceKey: string;
		kind: 'confirm' | 'decline';
		on: boolean;
		/** With "I can't": why, for the worship leaders, and the key of who could do it instead. */
		reason?: string;
		suggest?: string;
		told?: boolean;
	},
	today: string
): Promise<OwnOutcome> {
	const refused = door(who, await bandDate(db, i.serviceKey), today);
	if (refused) return refused;
	const ask = { kind: 'band', serviceKey: i.serviceKey } as const;
	const picked =
		i.kind === 'decline' && i.on ? await pickedCover(db, who.person, ask, i.suggest ?? '') : null;
	const back = i.kind === 'confirm' ? i.on : !i.on;
	const asked = back ? await askedBefore(db, who.person, ask) : '';
	const r =
		i.kind === 'confirm'
			? await setBandConfirm(db, { rota: who.person, serviceKey: i.serviceKey, on: i.on })
			: await setBandDecline(db, {
					rota: who.person,
					serviceKey: i.serviceKey,
					on: i.on,
					reason: i.reason,
					suggested: picked && picked !== 'gone' ? picked.person : undefined,
					told: i.told
				});
	if (!r.ok) return refuse(409, 'You are not on that service any more.');
	if (i.kind === 'confirm')
		return {
			ok: true,
			message: sayAll(i.on ? 'Thanks, you are down as there.' : 'Taken back.', asked)
		};
	if (!i.on) return { ok: true, message: sayAll('Good, you are back on.', asked) };
	return {
		ok: true,
		message: sayAll(
			'Thanks for telling us. The worship leaders will find cover.',
			await pickNote(db, who.person, ask, picked, !!i.told)
		)
	};
}

const answerWords = (a: 'yes' | 'no' | null) =>
	a === 'yes' ? 'Thanks, see you there.' : a === 'no' ? 'Noted.' : 'Taken back.';

/** The person's own answer for a band service's rehearsal (null takes it back). */
export async function answerRehearsalOwn(
	db: D1Database,
	who: OwnWho,
	i: { serviceKey: string; answer: 'yes' | 'no' | null },
	today: string
): Promise<OwnOutcome> {
	const refused = door(who, await bandDate(db, i.serviceKey), today);
	if (refused) return refused;
	const ok = await answerRehearsal(db, {
		rota: who.person,
		serviceKey: i.serviceKey,
		answer: i.answer
	});
	return ok
		? { ok: true, message: answerWords(i.answer) }
		: refuse(409, 'There is no rehearsal on a service you are on.');
}

/** "Can you sing?" for one Sunday (null takes it back). Only someone on the choir list. */
export async function answerChoir(
	db: D1Database,
	who: OwnWho,
	i: {
		date: string;
		answer: 'yes' | 'no' | null;
		reason?: string;
		suggest?: string;
		told?: boolean;
	},
	today: string
): Promise<OwnOutcome> {
	const refused = door(who, /^\d{4}-\d{2}-\d{2}$/.test(i.date) ? i.date : null, today);
	if (refused) return refused;
	const ask = { kind: 'choir', date: i.date } as const;
	const picked = i.answer === 'no' ? await pickedCover(db, who.person, ask, i.suggest ?? '') : null;
	const asked = i.answer === 'no' ? '' : await askedBefore(db, who.person, ask);
	const ok = await setChoirSunday(db, {
		person: who.person,
		date: i.date,
		answer: i.answer,
		reason: i.reason,
		suggested: picked && picked !== 'gone' ? picked.person : undefined,
		told: i.told
	});
	return ok
		? {
				ok: true,
				message: sayAll(
					answerWords(i.answer),
					asked,
					await pickNote(db, who.person, ask, picked, !!i.told)
				)
			}
		: refuse(409, 'You are not on the choir list.');
}

/** "I've learned the set", on or taken back. */
export async function learnedOwn(
	db: D1Database,
	who: OwnWho,
	i: { serviceKey: string; on: boolean },
	today: string
): Promise<OwnOutcome> {
	const refused = door(who, await bandDate(db, i.serviceKey), today);
	if (refused) return refused;
	const ok = await setLearned(db, { rota: who.person, serviceKey: i.serviceKey, on: i.on });
	return ok
		? { ok: true, message: i.on ? 'Thanks, noted.' : 'Taken back.' }
		: refuse(409, 'You are not on that service.');
}

/** The person's own key for a song on a service that has not gone ('' takes it off). */
export async function songKeyOwn(
	db: D1Database,
	who: OwnWho,
	i: { id: number; songKey: string },
	today: string
): Promise<OwnOutcome> {
	const songKey = Number.isInteger(i.id) ? await setlistServiceKey(db, i.id) : null;
	const refused = door(who, songKey ? await bandDate(db, songKey) : null, today);
	if (refused) return refused;
	const r = await setSingerKey(db, {
		setlistId: i.id,
		rota: who.person,
		songKey: i.songKey,
		by: who.person
	});
	if (r.ok) return { ok: true, message: 'Your key is saved.' };
	return refuse(
		400,
		r.reason === 'invalid'
			? 'A key looks like C, F#, Bb or Am.'
			: r.reason === 'gone'
				? 'That song is not there any more.'
				: 'You are not on the band rota.'
	);
}

// ---------- the form side ----------

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
/** What comes with a band or choir "I can't"; a page from before this release sends neither. */
export const cantExtras = (f: FormData) => ({
	reason: text(f, 'reason'),
	suggest: text(f, 'suggest'),
	told: saidSo(f)
});
const yesNo = (f: FormData): 'yes' | 'no' | null => {
	const a = text(f, 'answer');
	return a === 'yes' || a === 'no' ? a : null;
};

const whoFrom = (locals: App.Locals, rota: string, person: string): OwnWho => ({
	rota,
	person,
	acting: locals.roles.includes(ACTING_ROLE) || !!locals.actor,
	actingWords: actingRefusal(locals.rota)
});

const send = (r: OwnOutcome, extra: Record<string, unknown> = {}) =>
	r.ok ? { message: r.message, ...extra } : fail(r.status, { message: r.message, ...extra });

export const ownActions: Actions = {
	// AV and Creative: "I'll be there" and taking it back (`on=no`).
	confirmRota: async ({ locals, request, url }) => {
		const f = await request.formData();
		const rota = await answerer(env.DB, locals, url, text(f, 'id'));
		const r = await answerRota(
			env.DB,
			whoFrom(locals, rota, rota),
			{ id: text(f, 'id'), on: text(f, 'on') !== 'no' },
			todayIso()
		);
		return send(r);
	},
	cantRota: async ({ locals, request, url }) => {
		const f = await request.formData();
		const id = text(f, 'id');
		const rota = await answerer(env.DB, locals, url, id);
		// Only a name from the person's own cover list is kept (a typed or tampered one is dropped).
		const cover = (await coverForPerson(env.DB, rota, todayIso()))[id] ?? {};
		const suggested = cleanSuggestions(f, cover);
		const r = await cantMakeRota(
			teamDeps(),
			whoFrom(locals, rota, rota),
			{ id, note: text(f, 'note'), suggested, told: saidSo(f) },
			todayIso()
		);
		if (!r.ok) return send(r);
		queuePush(); // the leaders have cover to find
		const note = await avPickNote(env.DB, env as unknown as AskEnv, id, f, suggested);
		return send({ ...r, message: sayAll(r.message, note) });
	},
	// The band: "I'll be there" and "I can't make it" for a seat, with `on=no` taking each back.
	confirmSeat: async ({ locals, request, url }) => {
		await requireBand(locals, url, 'band.read');
		const f = await request.formData();
		const r = await answerSeat(
			env.DB,
			whoFrom(locals, locals.rota ?? '', bandWho(locals)),
			{ serviceKey: text(f, 'serviceKey'), kind: 'confirm', on: text(f, 'on') !== 'no' },
			todayIso()
		);
		return send(r);
	},
	cantSeat: async ({ locals, request, url }) => {
		await requireBand(locals, url, 'band.read');
		const f = await request.formData();
		const r = await answerSeat(
			env.DB,
			whoFrom(locals, locals.rota ?? '', bandWho(locals)),
			{
				serviceKey: text(f, 'serviceKey'),
				kind: 'decline',
				on: text(f, 'on') !== 'no',
				...cantExtras(f)
			},
			todayIso()
		);
		return send(r);
	},
	rehearsal: async ({ locals, request, url }) => {
		await requireBand(locals, url, 'band.read');
		const f = await request.formData();
		const r = await answerRehearsalOwn(
			env.DB,
			whoFrom(locals, locals.rota ?? '', bandWho(locals)),
			{ serviceKey: text(f, 'serviceKey'), answer: yesNo(f) },
			todayIso()
		);
		return send(r);
	},
	learned: async ({ locals, request, url }) => {
		await requireBand(locals, url, 'band.read');
		const f = await request.formData();
		const r = await learnedOwn(
			env.DB,
			whoFrom(locals, locals.rota ?? '', bandWho(locals)),
			{ serviceKey: text(f, 'serviceKey'), on: text(f, 'on') !== 'no' },
			todayIso()
		);
		return send(r);
	},
	myKey: async ({ locals, request, url }) => {
		await requireBand(locals, url, 'band.read');
		const f = await request.formData();
		const r = await songKeyOwn(
			env.DB,
			whoFrom(locals, locals.rota ?? '', bandWho(locals)),
			{ id: Number.parseInt(text(f, 'id'), 10), songKey: text(f, 'songKey') },
			todayIso()
		);
		return send(r);
	},
	// The choir's "Can you sing?" for the date (the date is the page's own day, checked against today).
	choir: async ({ locals, request, url }) => {
		requireCan(locals, 'worship.enter', url);
		const f = await request.formData();
		const r = await answerChoir(
			env.DB,
			whoFrom(locals, locals.rota ?? '', bandWho(locals)),
			{ date: text(f, 'date'), answer: yesNo(f), ...cantExtras(f) },
			todayIso()
		);
		return send(r);
	},
	// "I'm here": only today, only in the window (`imHere` checks both), only for someone on the rota.
	here: async ({ locals, url }) => {
		requireArrivalsOn(env);
		const { rota } = requireRole(locals, 'volunteer', url);
		const who = whoFrom(locals, rota, rota);
		if (who.acting) return fail(403, { message: who.actingWords });
		const r = await imHere(env.DB, rota, new Date(), 'button');
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	}
};
