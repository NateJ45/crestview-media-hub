// A person's own part in a team added in the hub (docs/TEAMS-AS-DATA-AUDIT.md slice 6): the places
// they hold, their "I'll be there" and their "I can't make it". Kept apart from AV and Creative on
// purpose, the way a band seat is: an answer here never confirms, lapses or frees a job of theirs,
// marks them away or tells an AV or Creative leader. It is stored beside the others under the
// row's id with `#teams` after it, which no reader that joins on a service finds.
import { heldWordsOn } from '#lib/service-words.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import type { Service, SlotKey } from '#lib/rota-types.js';
import { finishedToday, specialOver } from '#lib/service-day.js';
import { personIn, slotTeam, teamSeats } from '#lib/slots.js';
import { JOBS, jobWords, longDate } from '#lib/team.js';
import { addedJobTeams } from '#lib/team-reach.js';
import type { TeamId } from '#lib/teams.js';
import {
	confirmationsFor,
	storeConfirmation,
	TEAM_PART,
	unconfirm,
	type ConfirmationRow,
	type Outcome
} from './confirmations.js';
import {
	addDays,
	audit,
	getMeta,
	getService,
	listChecklists,
	servicesInRange,
	withTeamSeats
} from './db.js';
import { recordDeclines } from './declines.js';
import { callAction } from './sheet.js';
import { refusalWords, type Deps } from './team-actions.js';
import { toCard, type SundayCard } from './team-sundays.js';

/** The teams added in the hub whose places this person fills: their own, every one for an admin. */
export const seatTeams = (roles: readonly AnyRole[]): TeamId[] =>
	addedJobTeams().filter((t) => can(roles, 'rota.edit', t));

export const partId = (serviceId: string): string => `${serviceId}${TEAM_PART}`;
export const isPartId = (id: string): boolean => id.endsWith(TEAM_PART);
/** The row an id is about, whichever part of it the id names. */
export const rowOf = (id: string): string => (isPartId(id) ? id.slice(0, -TEAM_PART.length) : id);

/** The places someone holds on a row, of the teams in use: a retired team asks nobody anything. */
export const heldFor = (s: Service, rota: string): SlotKey[] =>
	rota
		? teamSeats(s).filter((k) => personIn(s, k) === rota && addedJobTeams().includes(slotTeam(k)))
		: [];

/** Whether this person said yes to this very place. */
export const saidYes = (
	rows: readonly ConfirmationRow[],
	serviceId: string,
	person: string,
	slot: string
): boolean =>
	rows.some(
		(c) =>
			c.serviceId === partId(serviceId) && c.person === person && c.slots.split(',').includes(slot)
	);

/** Their dates for these rows, each a card of its own beside the AV and Creative one. */
export async function teamCards(
	db: D1Database,
	plain: readonly Service[],
	rota: string,
	today: string
): Promise<SundayCard[]> {
	if (!rota || !addedJobTeams().length) return [];
	const rows = await withTeamSeats(db, plain);
	const mine = rows.flatMap((s) => {
		const held = heldFor(s, rota);
		return held.length ? [{ s, held }] : [];
	});
	if (!mine.length) return [];
	const [meta, lists, said] = await Promise.all([
		getMeta(db),
		listChecklists(db),
		confirmationsFor(
			db,
			mine.map((m) => partId(m.s.id))
		)
	]);
	return mine.map(({ s, held }) => {
		const yes = held.every((k) => saidYes(said, s.id, rota, k));
		const jobs = held.map((k) => JOBS[k]);
		const card = toCard(s, rota, meta?.setup ?? null, lists, today, yes, false, jobs);
		// Being away or on standby is the AV and Creative rota's word: the place still waits for a reply.
		return { ...card, id: partId(s.id), standby: false, learning: false, away: false };
	});
}

/** Every date ahead they hold a place on (today's goes once its services are over). */
export async function myTeamCards(db: D1Database, rota: string, today: string, now = new Date()) {
	// No such team: nothing is read (docs/PERFORMANCE.md).
	if (!addedJobTeams().length) return [];
	const [rows, meta] = await Promise.all([
		servicesInRange(db, today, addDays(today, 366)),
		getMeta(db)
	]);
	const setup = meta?.setup ?? null;
	return teamCards(
		db,
		rows.filter((s) => !finishedToday(now, s, setup)),
		rota,
		today
	);
}

async function held(db: D1Database, rota: string, id: string, today: string) {
	const row = await getService(db, rowOf(id));
	const [s] = row ? await withTeamSeats(db, [row]) : [];
	if (!s) return { ok: false as const, message: 'That date is no longer on the rota.' };
	const over =
		s.date < today ||
		(s.date === today && finishedToday(new Date(), s, (await getMeta(db))?.setup ?? null));
	if (over) return { ok: false as const, message: 'That date has already happened.' };
	const slots = heldFor(s, rota);
	if (!slots.length)
		return { ok: false as const, message: `You are not on a job on ${longDate(s.date)}.` };
	return { ok: true as const, s, slots };
}

/** "I'll be there", for these places only. */
export async function confirmPart(
	db: D1Database,
	rota: string,
	id: string,
	today: string,
	recordedBy: string | null = null
): Promise<Outcome> {
	const h = await held(db, rota, id, today);
	if (!h.ok) return h;
	await storeConfirmation(db, rota, partId(h.s.id), h.slots.join(','), 'app', recordedBy);
	return { ok: true, message: `Thanks. You've said you'll be there on ${longDate(h.s.date)}.` };
}

/** "I can't make it": their places open, and their team's leaders see it in For you (`teamCants`). */
export async function cantPart(
	d: Deps,
	rota: string,
	id: string,
	today: string,
	/** "Anything the leaders should know", for this team's leaders. */
	note = '',
	recordedBy: string | null = null
): Promise<Outcome> {
	const h = await held(d.db, rota, id, today);
	if (!h.ok) return h;
	const freed: SlotKey[] = [];
	let refusal = '';
	for (const slot of h.slots) {
		const r = await callAction(d.sheet, {
			action: 'setSlot',
			by: rota,
			id: h.s.id,
			slot,
			value: '',
			expected: rota
		});
		if (r.ok) freed.push(slot);
		else refusal = refusalWords(r);
	}
	const words = note.trim().slice(0, 400);
	await audit(d.db, recordedBy ?? rota, 'cantMakeIt', {
		id: partId(h.s.id),
		slots: freed,
		ok: !refusal,
		...(words ? { note: words } : {}),
		...(recordedBy ? { recorded: true } : {})
	});
	if (freed.length) {
		await recordDeclines(d.db, rota, h.s.id, freed, {}, undefined, recordedBy);
		// A yes to a place they left must not count if they are put back in it.
		await unconfirm(d.db, rota, partId(h.s.id), recordedBy);
		try {
			await d.refresh?.();
		} catch (e) {
			console.error('refresh after action failed', e);
		}
	}
	return refusal
		? { ok: false, message: refusal }
		: { ok: true, message: 'Thanks for telling us.' };
}

export interface TeamCant {
	team: TeamId;
	day: string;
	person: string;
	slot: SlotKey;
	job: string;
	/** What they wrote for the leaders, if anything. */
	note: string;
}

/** For these teams' leaders: the places someone handed back that are still open, soonest first. */
export async function teamCants(
	db: D1Database,
	teams: readonly TeamId[],
	today: string
): Promise<TeamCant[]> {
	if (!teams.length) return [];
	const { results } = await db
		.prepare(
			`SELECT d.service_id, d.slot, d.person, d.at FROM declines d JOIN services s ON s.id = d.service_id
			 WHERE d.returned_at IS NULL AND s.date >= ? ORDER BY s.date, d.at DESC`
		)
		.bind(today)
		.all<{ service_id: string; slot: SlotKey; person: string; at: string }>();
	const asked = results.filter((r) => teams.includes(slotTeam(r.slot)));
	if (!asked.length) return [];
	// Only now, for these few: what each wrote, from the log, read by its date (the one index it has).
	const times = asked.map((r) => r.at).sort();
	const from = new Date(Date.parse(times[0]) - 60_000).toISOString();
	const [plain, said] = await Promise.all([
		servicesInRange(db, today, addDays(today, 366)),
		db
			.prepare(
				`SELECT who, json_extract(detail, '$.id') AS id, json_extract(detail, '$.note') AS note
				 FROM audit WHERE at >= ? AND at <= ? AND action = 'cantMakeIt' ORDER BY at`
			)
			.bind(from, times.at(-1))
			.all<{ who: string; id: string; note: string | null }>()
	]);
	const rows = new Map((await withTeamSeats(db, plain)).map((s) => [s.id, s]));
	const notes = new Map(said.results.map((n) => [`${n.who}|${n.id}`, n.note ?? '']));
	const seen = new Set<string>();
	return asked.flatMap((r) => {
		const s = rows.get(r.service_id);
		const at = `${r.service_id}:${r.slot}`;
		if (!s || seen.has(at) || specialOver(new Date(), s)) return [];
		seen.add(at);
		const who = personIn(s, r.slot);
		if (who !== '') return [];
		return [
			{
				team: slotTeam(r.slot),
				day: s.date.slice(0, 10),
				person: r.person,
				slot: r.slot,
				job: heldWordsOn([JOBS[r.slot]], s),
				note: notes.get(`${r.person}|${partId(r.service_id)}`) ?? ''
			}
		];
	});
}
