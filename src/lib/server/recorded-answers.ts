// Answers a leader writes down for somebody who told them (docs/REFERENCE.md "Recorded answers"): a
// yes or a "can't" on a rota place (AV, Creative, a team added in the hub), a band seat or a choir
// Sunday. It goes through the very functions the person's own press uses, so it has the same effect,
// with who wrote it down kept beside it (`recorded_by`) and a line in the date's History.
//
// The person is never messaged: not now (schedule-notices.ts leaves these changes out), and not
// later ("You're covered" is only for a "can't" they pressed). Their own answer always replaces a
// recorded one, and Undo only ever takes back a recorded one. The caller has checked that this
// leader may change that team's people.
import { env } from 'cloudflare:workers';
import type { Service, SlotKey } from '#lib/rota-types.js';
import { covers } from '#lib/away-dates.js';
import { cantTold, type RecordInfo } from '#lib/recorded.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { isSlotKey, personIn, slotTeam } from '#lib/slots.js';
import type { CardTeam } from '#lib/service-page.js';
import { jobsOf, longDate } from '#lib/team.js';
import { liveAway } from './away-store.js';
import { bandEmailsOn, type BandMailEnv } from './band-mail.js';
import {
	heldSeat,
	liveBandAnswer,
	ownBandRecorded,
	replacedBandAnswer,
	seatHeld,
	setBandConfirm,
	setBandDecline,
	type SeatNote
} from './band-member.js';
import { bandServiceDate } from './band-rota.js';
import { bandFirst, guestNames } from './band-names.js';
import { choirAnswer, setChoirSunday, unrecordChoir } from './choir.js';
import {
	confirmationsFor,
	heldSlots,
	isConfirmed,
	storeConfirmation,
	TEAM_PART,
	unrecordYes
} from './confirmations.js';
import { creativeEmailsOn, type CreativeMailEnv } from './creative-mail.js';
import { audit, getService, withTeamSeats } from './db.js';
import { readControls } from './email-controls.js';
import type { EditDeps } from './admin-actions.js';
import { alertsOn, type AlertEnv } from './leader-alerts.js';
import { mailTransport, type MailEnv } from './mail.js';
import { serviceHistoryRow } from './service-history-row.js';
import { callAction } from './sheet.js';
import { cantMakeIt, refusalWords, type Deps } from './team-actions.js';
import { cantPart, confirmPart, heldFor, partId, saidYes } from './team-part.js';

export type Recorded = 'yes' | 'no' | 'undo';
export type RecordOutcome = { ok: true; message: string } | { ok: false; message: string };

const no = (message: string): RecordOutcome => ({ ok: false, message });
const GONE = 'That service is not there any more.';
const PAST = 'That day is over.';
const MOVED = 'Someone changed that just now. The page shows what is there now.';
const THEIRS = 'They have answered for themselves since, so nothing was changed.';
const NOTHING = 'There is no recorded answer to take back.';
const NOT_YOURS = "That is another team's place.";
const OWN = 'That is your own place. Answer it under Your part.';
const firstName = (rota: string) => rota.trim().split(/\s+/)[0] ?? '';
const isOwnTeam = (team: string) => team !== 'av' && team !== 'creative';

/** A line for the date's History: "Sam said yes to Sound (recorded by Alex)". */
const note = (
	db: D1Database,
	i: { by: string; rowId: string; team: string; place: string; person: string; is: Recorded }
) =>
	serviceHistoryRow(db, {
		at: new Date().toISOString(),
		who: i.by,
		serviceId: i.rowId,
		team: i.team,
		field: `answer:${i.place}`,
		was: i.person,
		is: i.is
	}).run();

// ---------- AV, Creative and teams added in the hub ----------

export interface RotaAsk {
	rowId: string;
	slot: SlotKey;
	/** The rota name the page showed. */
	person: string;
	answer: Recorded;
	/** Who writes it down (`personKey`). */
	by: string;
	/** May this leader change this team's people? Asked for every place the answer touches. */
	leads: (team: string) => boolean;
}

/** Places handed back on a row that a leader wrote down and nobody has taken back. */
async function recordedNo(db: D1Database, person: string, rowId: string) {
	const { results } = await db
		.prepare(
			`SELECT slot, at, returned_at, recorded_by FROM declines
			 WHERE person = ?1 AND service_id = ?2 ORDER BY at`
		)
		.bind(person, rowId)
		.all<{ slot: string; at: string; returned_at: string | null; recorded_by: string | null }>();
	const last = new Map(results.map((r) => [r.slot, r]));
	return [...last.values()].flatMap((r) =>
		isSlotKey(r.slot) && !r.returned_at && r.recorded_by ? [{ slot: r.slot, at: r.at }] : []
	);
}

const noteAll = async (
	db: D1Database,
	a: RotaAsk,
	slots: readonly SlotKey[],
	is: Recorded
): Promise<void> => {
	for (const k of slots)
		await note(db, {
			by: a.by,
			rowId: a.rowId,
			team: slotTeam(k),
			place: k,
			person: a.person,
			is
		});
};

export async function recordRota(
	{ env: sheet, ...rest }: EditDeps,
	a: RotaAsk,
	today: string
): Promise<RecordOutcome> {
	const d: Deps = { ...rest, sheet };
	const plain = await getService(d.db, a.rowId);
	if (!plain) return no(GONE);
	if (plain.date.slice(0, 10) < today) return no(PAST);
	const [s] = await withTeamSeats(d.db, [plain]);
	const team = slotTeam(a.slot);
	const part = isOwnTeam(team);
	if (!a.leads(team)) return no(NOT_YOURS);
	if (!a.person) return no(MOVED);
	if (a.answer === 'undo') return undoRota(d, a, s, part);
	if (personIn(s, a.slot) !== a.person) return no(MOVED);
	if (a.person === a.by) return no(OWN);
	// One answer covers everything they do for the desks that day, so it must all be this leader's.
	const held = part ? heldFor(s, a.person) : jobsOf(s, a.person).map((j) => j.slot);
	const other = held.find((k) => !a.leads(slotTeam(k)));
	const name = firstName(a.person);
	if (other)
		return no(
			`${name} also has ${SLOT_INFO[other].job} that day, which another leader looks after. ` +
				`One answer covers both, so ask ${name} to answer.`
		);
	const id = part ? partId(a.rowId) : a.rowId;
	const rows = await confirmationsFor(d.db, [id]);
	if (a.answer === 'yes') {
		const said = part
			? held.every((k) => saidYes(rows, a.rowId, a.person, k))
			: isConfirmed(
					s,
					a.person,
					rows.find((r) => r.person === a.person)
				);
		if (said) return { ok: true, message: `${name} has said yes already.` };
		if (part) {
			const r = await confirmPart(d.db, a.person, id, today, a.by);
			if (!r.ok) return no(MOVED);
		} else {
			if (s.away.includes(a.person))
				return no(`${name} is marked away on ${longDate(s.date)}. Change that first.`);
			await storeConfirmation(d.db, a.person, id, heldSlots(s, a.person), 'app', a.by);
		}
	} else {
		const had = rows.find((r) => r.person === a.person);
		const r = part
			? await cantPart(d, a.person, id, today, '', a.by)
			: await cantMakeIt(d, a.person, id, '', today, {}, a.by);
		if (!r.ok) return no(r.message);
		// A team's own "can't" drops the yes it had; Undo gives it back.
		if (part && had)
			await d.db
				.prepare(
					`UPDATE declines SET replaced = ?1 WHERE person = ?2 AND service_id = ?3
					 AND recorded_by IS NOT NULL AND returned_at IS NULL
					 AND slot IN (SELECT value FROM json_each(?4))`
				)
				.bind(
					JSON.stringify({ slots: had.slots, at: had.at, via: had.via }),
					a.person,
					a.rowId,
					JSON.stringify(held)
				)
				.run();
	}
	await noteAll(d.db, a, held, a.answer);
	return {
		ok: true,
		message: a.answer === 'yes' ? `Recorded: ${name} said yes.` : `Recorded: ${name} can't make it.`
	};
}

async function undoRota(d: Deps, a: RotaAsk, s: Service, part: boolean): Promise<RecordOutcome> {
	const name = firstName(a.person);
	const id = part ? partId(a.rowId) : a.rowId;
	if (personIn(s, a.slot) === a.person) {
		const row = await d.db
			.prepare(`SELECT slots, recorded_by FROM confirmations WHERE person = ?1 AND service_id = ?2`)
			.bind(a.person, id)
			.first<{ slots: string; recorded_by: string | null }>();
		if (!row) return no(NOTHING);
		if (!row.recorded_by) return no(THEIRS);
		const slots = row.slots.split(',').filter(isSlotKey);
		if (slots.some((k) => !a.leads(slotTeam(k)))) return no(NOT_YOURS);
		if (!(await unrecordYes(d.db, { person: a.person, serviceId: id, by: a.by })))
			return no(THEIRS);
		await noteAll(d.db, a, slots, 'undo');
		return { ok: true, message: 'Taken back.' };
	}
	const all = (await recordedNo(d.db, a.person, a.rowId)).filter(
		(r) => isOwnTeam(slotTeam(r.slot)) === part
	);
	const pressed = all.find((r) => r.slot === a.slot);
	if (!pressed) return no(NOTHING);
	const back = all.filter((r) => r.at === pressed.at).map((r) => r.slot);
	if (back.some((k) => !a.leads(slotTeam(k)))) return no(NOT_YOURS);
	const taken = back.find((k) => personIn(s, k) !== '');
	if (taken) return no(`${SLOT_INFO[taken].job} has changed since, so nothing was put back.`);
	const put: SlotKey[] = [];
	let refusal = '';
	// Stamped before the place is filled, so a copy taken in between still knows whose press it was.
	const stamp = (k: SlotKey, at: string | null) =>
		d.db
			.prepare(
				`UPDATE declines SET returned_at = ?1 WHERE person = ?2 AND service_id = ?3 AND slot = ?4
				 AND at = ?5`
			)
			.bind(at, a.person, a.rowId, k, pressed.at)
			.run();
	for (const k of back) {
		await stamp(k, new Date().toISOString());
		const r = await callAction(d.sheet, {
			action: 'setSlot',
			by: a.by,
			id: a.rowId,
			slot: k,
			value: a.person,
			expected: ''
		});
		if (!r.ok) {
			await stamp(k, null);
			refusal = refusalWords(r);
			continue;
		}
		put.push(k);
	}
	if (!put.length) return no(refusal || MOVED);
	if (part)
		await d.db
			.prepare(
				`INSERT INTO confirmations (person, service_id, slots, at, via)
				 SELECT ?1, ?2, json_extract(replaced, '$.slots'), json_extract(replaced, '$.at'),
				   json_extract(replaced, '$.via')
				 FROM declines WHERE person = ?1 AND service_id = ?3 AND at = ?4 AND replaced IS NOT NULL
				 LIMIT 1
				 ON CONFLICT (person, service_id) DO NOTHING`
			)
			.bind(a.person, id, a.rowId, pressed.at)
			.run();
	// The "can't" marked them away; days they marked themselves stay.
	if (!part) {
		const day = s.date.slice(0, 10);
		const marked = (await liveAway(d.db, { from: day, to: day })).some(
			(x) => x.person === a.person && covers(x, day)
		);
		if (!marked)
			await callAction(d.sheet, {
				action: 'setAway',
				by: a.by,
				id: a.rowId,
				person: a.person,
				away: false
			});
	}
	await audit(d.db, a.by, 'backAfterAll', { id, slots: put, ok: true, recorded: true });
	try {
		await d.refresh?.();
	} catch (e) {
		console.error('refresh after undo failed', e);
	}
	await noteAll(d.db, a, put, 'undo');
	return { ok: true, message: refusal || `Put back. ${name} is on it again.` };
}

// ---------- the band ----------

export interface BandAsk {
	serviceKey: string;
	positionId: string;
	seat: number;
	person: string;
	answer: Recorded;
	by: string;
}

export async function recordBand(
	db: D1Database,
	a: BandAsk,
	today: string
): Promise<RecordOutcome> {
	const date = await bandServiceDate(db, a.serviceKey);
	if (!date) return no(GONE);
	if (date < today) return no(PAST);
	const held = await seatHeld(db, a);
	if (!a.person || held?.person !== a.person) return no(MOVED);
	if (a.person === a.by) return no(OWN);
	const [names, own, { yes, cant }] = await Promise.all([
		guestNames(db, [a.person]),
		heldSeat(db, a.person, a.serviceKey),
		liveBandAnswer(db, a.person, a.serviceKey)
	]);
	const name = bandFirst(names, a.person);
	// One answer a service, kept on their first place there, as their own press does.
	if (own?.position_id !== a.positionId || own.seat !== a.seat)
		return no(`${name} has another place on this service. Record the answer there.`);
	const done = async (message: string): Promise<RecordOutcome> => {
		await note(db, {
			by: a.by,
			rowId: held.rowId,
			team: 'band',
			place: a.positionId,
			person: a.person,
			is: a.answer
		});
		return { ok: true, message };
	};
	const base = { rota: a.person, serviceKey: a.serviceKey, recordedBy: a.by };
	if (a.answer === 'yes') {
		if (yes && !cant) return { ok: true, message: `${name} has said yes already.` };
		const r = await setBandConfirm(db, { ...base, on: true });
		return r.ok ? done(`Recorded: ${name} said yes.`) : no(MOVED);
	}
	if (a.answer === 'no') {
		if (cant) return { ok: true, message: `${name} has said they can't already.` };
		const r = await setBandDecline(db, { ...base, on: true });
		return r.ok ? done(`Recorded: ${name} can't make it.`) : no(MOVED);
	}
	// Undo: the recorded answer goes, and the one it replaced (the same moment) comes back.
	const it = cant ?? yes;
	if (!it) return no(NOTHING);
	if (!it.by) return no(THEIRS);
	if (cant) await setBandDecline(db, { ...base, on: false });
	else await setBandConfirm(db, { ...base, on: false });
	await replacedBandAnswer(db, a.person, a.serviceKey, cant ? 'yes' : 'no', it.at);
	return done('Taken back.');
}

// ---------- the choir ----------

export async function recordChoir(
	db: D1Database,
	a: { date: string; person: string; answer: Recorded; by: string },
	today: string
): Promise<RecordOutcome> {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date)) return no(GONE);
	if (a.date < today) return no(PAST);
	if (a.person === a.by) return no('Answer for yourself on the worship page.');
	const was = await choirAnswer(db, a.person, a.date);
	if (a.answer === 'undo') {
		if (!was) return no(NOTHING);
		if (!(await unrecordChoir(db, a))) return no(THEIRS);
	} else {
		if (was?.answer === a.answer) return { ok: true, message: 'They have said so already.' };
		const ok = await setChoirSunday(db, {
			person: a.person,
			date: a.date,
			answer: a.answer,
			recordedBy: a.by
		});
		if (!ok) return no('They are not on the choir list any more.');
	}
	// The choir answers for a whole Sunday, so its line sits on that Sunday's own row.
	const row = await db
		.prepare(`SELECT id FROM services WHERE date = ?1 ORDER BY special, id LIMIT 1`)
		.bind(a.date)
		.first<{ id: string }>();
	if (row)
		await note(db, {
			by: a.by,
			rowId: row.id,
			team: 'choir',
			place: 'choir',
			person: a.person,
			is: a.answer
		});
	return { ok: true, message: a.answer === 'undo' ? 'Taken back.' : 'Recorded.' };
}

// ---------- what the leaders' pages show ----------

/** Who hears of a "can't" for these teams, with the emails that are switched on now. */
export async function toldFor(
	db: D1Database,
	e: unknown = env
): Promise<(teams: readonly CardTeam[]) => string> {
	const sender = mailTransport(e as MailEnv);
	const controls = await readControls(db);
	const mail = {
		av: alertsOn(e as AlertEnv),
		creative:
			!!sender && creativeEmailsOn(e as CreativeMailEnv) && controls['creative-alert'].enabled,
		band: sender === 'api' && bandEmailsOn(e as BandMailEnv) && controls['band-alert'].enabled
	};
	return (teams) => cantTold(teams, mail);
}

export const recordInfo = (n: SeatNote | undefined, told: string, own: boolean): RecordInfo => ({
	told,
	...(n?.recordedBy ? { by: n.recordedBy } : {}),
	...(n?.reason ? { reason: n.reason } : {}),
	...(n?.suggested ? { suggested: n.suggested } : {}),
	...(own ? { own } : {})
});

/** For the leaders of these rows: what may be written down for a person on a place, or who said no. */
export async function recording(db: D1Database, rowIds: readonly string[], viewer: string) {
	const [told, by] = await Promise.all([toldFor(db), recordedOn(db, rowIds)]);
	return (
		rowId: string,
		slot: string,
		person: string,
		teams: readonly string[]
	): { answers?: string; record?: RecordInfo } => {
		if (!person) return {};
		const who = by.get(`${rowId}|${slot}|${person}`);
		return {
			answers: person,
			record: recordInfo(who ? { recordedBy: who } : undefined, told(teams), person === viewer)
		};
	};
}

/**
 * For the person themselves: which of their answers on one date a leader wrote down, and who, by
 * rota row (`partId` for a team added in the hub), band service key, or 'choir'.
 */
export async function ownRecorded(
	db: D1Database,
	person: string,
	date: string
): Promise<Record<string, string>> {
	const [band, { results: rest }] = await Promise.all([
		ownBandRecorded(db, person, date),
		db
			.prepare(
				`SELECT service_id AS id, recorded_by AS by FROM confirmations
			 WHERE person = ?1 AND recorded_by IS NOT NULL AND substr(service_id, 1, 10) = ?2
			 UNION ALL
			 SELECT 'choir', recorded_by FROM choir_sundays
			 WHERE person = ?1 AND date = ?2 AND archived_at IS NULL AND recorded_by IS NOT NULL`
			)
			.bind(person, date)
			.all<{ id: string; by: string }>()
	]);
	const results = [...band, ...rest];
	if (!results.length) return {};
	const names = await guestNames(
		db,
		results.map((r) => r.by)
	);
	return Object.fromEntries(results.map((r) => [r.id, bandFirst(names, r.by)]));
}

/** The leader who wrote down each live answer on these rows, by `rowId|slot|person`, first name. */
export async function recordedOn(
	db: D1Database,
	rowIds: readonly string[]
): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	if (!rowIds.length) return out;
	const ids = JSON.stringify(rowIds.flatMap((id) => [id, partId(id)]));
	type Row = { id: string; person: string; slots: string; by: string };
	const [yes, cant] = await Promise.all([
		db
			.prepare(
				`SELECT service_id AS id, person, slots, recorded_by AS by FROM confirmations
				 WHERE recorded_by IS NOT NULL AND service_id IN (SELECT value FROM json_each(?1))`
			)
			.bind(ids)
			.all<Row>(),
		db
			.prepare(
				`SELECT service_id AS id, person, slot AS slots, recorded_by AS by FROM declines
				 WHERE recorded_by IS NOT NULL AND returned_at IS NULL
				   AND service_id IN (SELECT value FROM json_each(?1)) ORDER BY at`
			)
			.bind(ids)
			.all<Row>()
	]);
	const rows = [...yes.results, ...cant.results];
	const names = await guestNames(
		db,
		rows.map((r) => r.by)
	);
	for (const r of rows)
		for (const k of r.slots.split(','))
			out.set(`${r.id.replace(TEAM_PART, '')}|${k}|${r.person}`, bandFirst(names, r.by));
	return out;
}
