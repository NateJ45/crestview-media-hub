// A service's title, "Clear this service" and "Delete this service" (docs/REFERENCE.md "Title, clear
// and delete", migration 0252), written through `callAction`. Nothing is removed: a delete hides a
// regular service from one date (`date_changes`, field `off`) or archives a special one's row, and
// keeps every place as it was; a clear empties what was ticked and keeps what it emptied. Undo puts
// it back. Nobody is emailed or alerted by any of it (schedule-notices.ts reads these rows to stay
// quiet). The other service that day is never touched.
import { offOn, serviceIdOf, titleOn } from '#lib/catalog.js';
import type { Action, ActionResult } from '#lib/rota-types.js';
import { cleanTitle, CLEAR_PARTS, type ClearPart, type QuietAct } from '#lib/service-acts.js';
import { SPECIAL_SERVICE } from '#lib/service-order.js';
import { churchClock } from '#lib/service-status.js';
import { isSlotKey, parseSlot, slotTeam } from '#lib/slots.js';
import type { Ctx } from './catalog.js';
import {
	findService,
	fullName,
	noteTeam,
	type ActBandRow,
	type ActDated,
	type ActNote,
	type Found
} from './service-acts-read.js';
import { serviceHistoryRow } from './service-history-row.js';
import { putAwayOrder } from './service-orders.js';

/** Why a swap closed when its service was deleted or cleared: that is not news on For you. */
export const SERVICE_GONE = 'The service changed';

const ok = (extra: { message?: string; undo?: number } = {}): ActionResult => ({
	ok: true,
	version: 'hub',
	...extra
});
const invalid = (message: string): ActionResult => ({ ok: false, reason: 'invalid', message });
const GONE: ActionResult = {
	ok: false,
	reason: 'not_found',
	message: 'That service is not on this date any more.'
};
const CHANGED: ActionResult = {
	ok: false,
	reason: 'stale',
	message: 'This service has changed since you opened this. Look again, then press it again.'
};

const list = (v: readonly unknown[]) => JSON.stringify(v);
const IN = (n: number) => `(SELECT value FROM json_each(?${n}))`;
const changes = (r: D1Result) => r.meta.changes ?? 0;

/** What was there before, so Undo can put it back. */
interface Was {
	/** [place, person, when, by whom], for every place on it. */
	seats: [string, string, string, string][];
	/** [seat, person, its version once emptied] of the band. */
	band: [number, string, number][];
	/** Band services put away with it. */
	bandKeys: string[];
	/** Asks that were open, and are not sent again. */
	asks: number;
	/** The teams whose people or times it moved. */
	teams: string[];
	bandRows?: ActBandRow[];
	order?: { version: number };
	dated?: ActDated[];
	notes?: ActNote[];
	title?: string;
	became?: string;
}
const none = (): Was => ({ seats: [], band: [], bandKeys: [], asks: 0, teams: [] });

const record = (
	c: Ctx,
	f: Found,
	kind: 'title' | 'clear' | 'delete',
	words: string,
	was: Was,
	name = fullName(f)
) =>
	c.db
		.prepare(
			`INSERT INTO service_acts (at, who, on_date, service_id, type, kind, words, was)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
		)
		.bind(
			c.at,
			c.by,
			f.date,
			f.id,
			f.type,
			kind,
			JSON.stringify({ name, words }),
			JSON.stringify(was)
		);

/** The mirror is built again when a row's `changed_at` moves. */
const touch = (c: Ctx, id: string) =>
	c.db
		.prepare(
			`UPDATE av_sundays SET version = version + 1, changed_at = ?2, changed_by = ?3
			 WHERE service_id = ?1`
		)
		.bind(id, c.at, c.by);

const datedWrite = (c: Ctx, date: string, type: string, x: ActDated) =>
	c.db
		.prepare(
			`INSERT INTO date_changes (on_date, type, field, value, changed_at, changed_by)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
			 ON CONFLICT (on_date, type, field) DO UPDATE SET value = excluded.value,
			   changed_at = excluded.changed_at, changed_by = excluded.changed_by`
		)
		.bind(date, type, x.field, x.value, x.changed_at, x.changed_by);
const datedGone = (c: Ctx, date: string, type: string, fields: string[]) =>
	c.db
		.prepare(`DELETE FROM date_changes WHERE on_date = ?1 AND type = ?2 AND field IN ${IN(3)}`)
		.bind(date, type, list(fields));
const mine = (c: Ctx, field: string, value: string): ActDated => ({
	field,
	value,
	changed_at: c.at,
	changed_by: c.by
});

// ---------- the title ----------

const titleWrite = (c: Ctx, date: string, key: string, title: string) =>
	title ? datedWrite(c, date, key, mine(c, 'title', title)) : datedGone(c, date, key, ['title']);

export async function setServiceTitle(
	c: Ctx,
	a: Extract<Action, { action: 'setServiceTitle' }>
): Promise<ActionResult> {
	const now = new Date(c.at);
	const t = cleanTitle(String(a.title ?? ''));
	if ('problem' in t) return invalid(t.problem);
	const f = await findService(c.db, a.key, now);
	if (!f) return GONE;
	if (f.date < churchClock(now).date) return invalid('This service is over, so its title stays.');
	if (a.was !== f.title) return CHANGED;
	if (t.title === f.title) return ok({ message: 'That is its title already.' });
	const [logged] = await c.db.batch([
		record(
			c,
			f,
			'title',
			t.title ? `given the title ${t.title}` : 'title taken off',
			{ ...none(), title: f.title, became: t.title },
			f.name
		),
		titleWrite(c, f.date, f.type || f.id, t.title),
		touch(c, f.id)
	]);
	return ok({
		undo: Number(logged.meta.last_row_id),
		message: t.title ? 'Title saved.' : 'The title is off.'
	});
}

// ---------- what was waiting on it ----------

/**
 * Closes whatever was waiting on these places: asks, offers, "ask in turn" (or the next person would
 * be asked for a service that is not there) and swaps, whichever side of one they are.
 */
async function closeAsks(
	c: Ctx,
	id: string,
	slots: string[],
	bandKeys: string[],
	bandSeats: number[]
): Promise<{ write: D1PreparedStatement[]; open: number }> {
	const s = list(slots);
	const k = list(bandKeys);
	const [asks, worship] = await Promise.all([
		c.db
			.prepare(
				`SELECT count(*) AS n FROM slot_requests
				 WHERE service_id = ?1 AND slot IN ${IN(2)} AND status = 'open'`
			)
			.bind(id, s)
			.first<{ n: number }>(),
		c.db
			.prepare(
				`SELECT count(*) AS n FROM worship_asks
				 WHERE kind = 'band' AND ref IN ${IN(1)} AND status = 'open'`
			)
			.bind(k)
			.first<{ n: number }>()
	]);
	return {
		open: (asks?.n ?? 0) + (worship?.n ?? 0),
		write: [
			c.db
				.prepare(
					`UPDATE cover_cascades SET status = 'stopped', ended_at = ?3, outcome = ?4
					 WHERE service_id = ?1 AND slot IN ${IN(2)} AND status = 'running'`
				)
				.bind(id, s, c.at, SERVICE_GONE),
			c.db
				.prepare(
					`UPDATE slot_requests SET status = 'withdrawn', answered_at = ?3, outcome = ?4
					 WHERE service_id = ?1 AND slot IN ${IN(2)} AND status = 'open'`
				)
				.bind(id, s, c.at, SERVICE_GONE),
			c.db
				.prepare(
					`UPDATE slot_offers SET status = 'withdrawn', decided_at = ?3, decided_by = ?4
					 WHERE service_id = ?1 AND slot IN ${IN(2)} AND status = 'open'`
				)
				.bind(id, s, c.at, c.by),
			c.db
				.prepare(
					`UPDATE swaps SET status = 'withdrawn', decided_at = ?3, decided_by = ?4, outcome = ?5
					 WHERE status IN ('open', 'agreed') AND ((service_id = ?1 AND slot IN ${IN(2)})
					   OR (want_service_id = ?1 AND want_slot IN ${IN(2)}))`
				)
				.bind(id, s, c.at, c.by, SERVICE_GONE),
			c.db
				.prepare(
					`UPDATE worship_asks SET status = 'withdrawn', answered_at = ?1, outcome = ?3
					 WHERE kind = 'band' AND ref IN ${IN(2)} AND status = 'open'`
				)
				.bind(c.at, k, SERVICE_GONE),
			c.db
				.prepare(
					`UPDATE band_swaps SET state = 'lapsed', decided_at = ?1, decided_by = ?3
					 WHERE state = 'open' AND (slot_id IN ${IN(2)} OR with_slot_id IN ${IN(2)})`
				)
				.bind(c.at, list(bandSeats), c.by)
		]
	};
}

/** Every place that goes with a deleted service; a date's last one takes the whole-day places too. */
async function placesOf(c: Ctx, f: Found): Promise<string[]> {
	const { results } = await c.db
		.prepare(`SELECT slot FROM assignments WHERE service_id = ?1`)
		.bind(f.id)
		.all<{ slot: string }>();
	const of = (k: string) => parseSlot(k)?.part ?? 'day';
	return results
		.map((r) => r.slot)
		.filter((k) => f.special || of(k) === f.type || (f.alone && of(k) === 'day'));
}

// ---------- delete ----------

export async function deleteService(
	c: Ctx,
	a: Extract<Action, { action: 'deleteService' }>
): Promise<ActionResult> {
	const f = await findService(c.db, a.key, new Date(c.at));
	if (!f) return GONE;
	if (f.blocked) return invalid(f.blocked);
	if (a.stamp !== f.stamp) return CHANGED;
	const keys = f.band.map((b) => b.service_key);
	const asks = await closeAsks(
		c,
		f.id,
		await placesOf(c, f),
		keys,
		f.bandSeats.map((s) => s.id)
	);
	const [logged] = await c.db.batch([
		record(c, f, 'delete', 'deleted', {
			...none(),
			seats: f.seats.map((s) => [s.slot, s.person, s.at, s.by]),
			bandKeys: keys,
			asks: asks.open
		}),
		...(f.special
			? [
					c.db
						.prepare(
							`UPDATE av_sundays SET archived_at = ?2, version = version + 1, changed_at = ?2,
							   changed_by = ?3 WHERE service_id = ?1 AND archived_at IS NULL`
						)
						.bind(f.id, c.at, c.by)
				]
			: [datedWrite(c, f.date, f.type, mine(c, 'off', 'yes')), touch(c, f.id)]),
		c.db
			.prepare(
				`UPDATE band_services SET archived_at = ?2, version = version + 1, updated_at = ?2,
				   updated_by = ?3 WHERE service_key IN ${IN(1)} AND archived_at IS NULL`
			)
			.bind(list(keys), c.at, c.by),
		...asks.write
	]);
	return ok({
		undo: Number(logged.meta.last_row_id),
		message: `${fullName(f)} is deleted. Nobody has been told.`
	});
}

// ---------- clear ----------

export async function clearService(
	c: Ctx,
	a: Extract<Action, { action: 'clearService' }>
): Promise<ActionResult> {
	const parts = CLEAR_PARTS.filter((p) => a.parts.includes(p));
	if (!parts.length) return invalid('Tick what to clear first.');
	const f = await findService(c.db, a.key, new Date(c.at));
	if (!f) return GONE;
	if (f.blocked) return invalid(f.blocked);
	if (a.stamp !== f.stamp) return CHANGED;
	const was = none();
	const did: ClearPart[] = [];
	const write: D1PreparedStatement[] = [];
	const leads = (team: string) => a.teams.includes(team);

	if (parts.includes('order') && f.order) {
		if (!a.order) return invalid('Only a worship leader can clear the order.');
		did.push('order');
		was.order = { version: f.order.version + 1 };
		write.push(
			...putAwayOrder(
				c.db,
				{ serviceId: f.id, service: f.service, expectedVersion: f.order.version, by: c.by },
				'archive',
				c.at
			)
		);
	}
	const seats = parts.includes('people') ? f.seats.filter((s) => leads(s.team)) : [];
	const band = parts.includes('people') && leads('band') ? f.bandSeats : [];
	if (seats.length || band.length) {
		did.push('people');
		was.seats = seats.map((s) => [s.slot, s.person, s.at, s.by]);
		was.band = band.map((s) => [s.id, s.person, s.version + 1]);
		was.teams.push(...seats.map((s) => s.team), ...(band.length ? ['band'] : []));
		const asks = await closeAsks(
			c,
			f.id,
			seats.map((s) => s.slot),
			[],
			band.map((s) => s.id)
		);
		was.asks = asks.open;
		write.push(
			...asks.write,
			...seats.flatMap((s) => [
				seatWrite(c, f.id, s.slot, s.person, '', c.at, c.by),
				seatHistory(c, f.id, s.slot, s.person, '')
			]),
			...band.flatMap((s) => bandWrite(c, s.id, s.person, '', 'seat')),
			bandAnswers(
				c,
				band.map((s) => [s.key, s.person]),
				null,
				c.at
			)
		);
	}
	if (parts.includes('times')) {
		const notes = f.notes.filter((n) => leads(noteTeam(n.team)));
		const rows = leads('band') ? f.band.filter((b) => b.call_time || b.rehearsal_at) : [];
		if (f.dated.length || notes.length || rows.length) {
			did.push('times');
			Object.assign(was, { dated: f.dated, notes, bandRows: rows });
			was.teams.push(...notes.map((n) => noteTeam(n.team)), ...(rows.length ? ['band'] : []));
			write.push(
				datedGone(c, f.date, f.type || f.id, ['time', 'place']),
				...notes.flatMap((n) => noteWrite(c, f.id, n.team, n.call_time, '')),
				...rows.map((b) => bandTimes(c, b, { ...b, call_time: '', rehearsal_at: '' }))
			);
		}
	}
	if (!did.length) return invalid('There is nothing there to clear.');
	was.teams = [...new Set(was.teams)];
	const what = did.length > 1 ? `${did.slice(0, -1).join(', ')} and ${did.at(-1)}` : did[0];
	const [logged] = await c.db.batch([
		record(c, f, 'clear', `${what} cleared`, was),
		...write,
		touch(c, f.id)
	]);
	return ok({
		undo: Number(logged.meta.last_row_id),
		message: did.includes('people') ? 'Cleared. Nobody has been told.' : 'Cleared.'
	});
}

/** Standby and learning are the day row's own columns. */
const wide = (slot: string) => slot === 'standby' || slot === 'learning';
const teamOf = (slot: string): string =>
	!wide(slot) && isSlotKey(slot) ? (slotTeam(slot) as string) : 'av';

/** One place, only while it still holds who was read. */
const seatWrite = (
	c: Ctx,
	id: string,
	slot: string,
	was: string,
	is: string,
	at: string,
	by: string
) =>
	wide(slot)
		? c.db
				.prepare(`UPDATE av_sundays SET ${slot} = ?3 WHERE service_id = ?1 AND ${slot} = ?2`)
				.bind(id, was, is)
		: c.db
				.prepare(
					`UPDATE assignments SET person = ?4, version = version + 1, changed_at = ?5,
					   changed_by = ?6 WHERE service_id = ?1 AND slot = ?2 AND person = ?3`
				)
				.bind(id, slot, was, is, at, by);
/** AV's places keep their history in `av_history`; every other team's in `service_history`. */
const seatHistory = (c: Ctx, id: string, slot: string, was: string, is: string) =>
	teamOf(slot) === 'av'
		? c.db
				.prepare(
					`INSERT INTO av_history (at, who, source, area, row_key, field, old_value, new_value)
					 VALUES (?1, ?2, 'hub', 'sundays', ?3, ?4, ?5, ?6)`
				)
				.bind(c.at, c.by, id, slot, was, is)
		: serviceHistoryRow(c.db, {
				at: c.at,
				who: c.by,
				serviceId: id,
				team: teamOf(slot),
				field: slot,
				was,
				is
			});
const bandWrite = (c: Ctx, id: number, was: string, is: string, kind: 'seat' | 'seat-undo') => [
	c.db
		.prepare(
			`UPDATE band_slots SET person = ?3, version = version + 1, updated_at = ?4, updated_by = ?5
			 WHERE id = ?1 AND person = ?2 AND archived_at IS NULL`
		)
		.bind(id, was, is, c.at, c.by),
	c.db
		.prepare(
			`INSERT INTO band_history (service_key, slot_id, kind, was_value, now_value, at, changed_by)
			 SELECT service_key, id, ?2, ?3, ?4, ?5, ?6 FROM band_slots WHERE id = ?1`
		)
		.bind(id, kind, was ? 'filled' : 'open', is ? 'filled' : 'open', c.at, c.by)
];
/** Band answers go away with the place (`from` null) and come back with it (`from` when they went). */
const bandAnswers = (c: Ctx, who: [string, string][], from: string | null, to: string | null) =>
	c.db
		.prepare(
			`UPDATE OR IGNORE band_confirmations SET archived_at = ?2 WHERE archived_at IS ?3
			 AND service_key || '|' || rota IN ${IN(1)}`
		)
		.bind(list(who.map(([key, rota]) => `${key}|${rota}`)), to, from);
const noteWrite = (c: Ctx, id: string, team: string, was: string, is: string) => [
	c.db
		.prepare(
			`UPDATE service_notes SET call_time = ?4, version = version + 1, updated_at = ?5,
			   updated_by = ?6 WHERE service_id = ?1 AND team = ?2 AND call_time = ?3`
		)
		.bind(id, team, was, is, c.at, c.by),
	serviceHistoryRow(c.db, {
		at: c.at,
		who: c.by,
		serviceId: id,
		team: noteTeam(team),
		field: 'callTime',
		was,
		is
	})
];
const bandTimes = (c: Ctx, was: ActBandRow, is: ActBandRow) =>
	c.db
		.prepare(
			`UPDATE band_services SET call_time = ?4, rehearsal_at = ?5, version = version + 1,
			   updated_at = ?6, updated_by = ?7
			 WHERE service_key = ?1 AND call_time = ?2 AND rehearsal_at = ?3`
		)
		.bind(
			was.service_key,
			was.call_time,
			was.rehearsal_at,
			is.call_time,
			is.rehearsal_at,
			c.at,
			c.by
		);

// ---------- undo ----------

export interface ActRow {
	id: number;
	at: string;
	who: string;
	on_date: string;
	service_id: string;
	type: string;
	kind: 'title' | 'clear' | 'delete';
	words: string;
	was: string;
	undone_at: string | null;
}
export const readAct = (db: D1Database, id: number) =>
	db.prepare(`SELECT * FROM service_acts WHERE id = ?1`).bind(id).first<ActRow>();

/** The teams whose people or times it moved, and whether it moved the order: who may undo it. */
export function actReach(row: Pick<ActRow, 'was'>): { teams: string[]; order: boolean } {
	const was = JSON.parse(row.was) as Was;
	return { teams: was.teams, order: !!was.order };
}

const serviceOf = (row: ActRow): string =>
	row.type ? (serviceIdOf(row.type) as string) : SPECIAL_SERVICE;

export async function undoServiceAct(c: Ctx, id: number): Promise<ActionResult> {
	const row = await readAct(c.db, id);
	if (!row) return { ok: false, reason: 'not_found', message: 'That is not here to undo.' };
	if (row.undone_at) return invalid('That is already undone.');
	if (row.on_date < churchClock(new Date(c.at)).date)
		return invalid('That date has passed, so it stays as it is.');
	const was = JSON.parse(row.was) as Was;
	const done = c.db
		.prepare(
			`UPDATE service_acts SET undone_at = ?2, undone_by = ?3 WHERE id = ?1 AND undone_at IS NULL`
		)
		.bind(id, c.at, c.by);
	if (row.kind === 'title') {
		const key = row.type || row.service_id;
		if (titleOn(key, row.on_date) !== was.became)
			return invalid('The title has been changed again since, so it was not undone.');
		await c.db.batch([
			done,
			titleWrite(c, row.on_date, key, was.title ?? ''),
			touch(c, row.service_id)
		]);
		return ok({ message: 'Undone.' });
	}
	const asked = was.asks
		? ` ${was.asks === 1 ? 'One ask was closed and is' : `${was.asks} asks were closed and are`} not sent again.`
		: '';
	if (row.kind === 'delete') {
		await c.db.batch([done, ...bringBack(c, row, was)]);
		const { name } = JSON.parse(row.words) as { name: string };
		return ok({ message: `${name} is back, as it was.${asked}` });
	}
	return undoClear(c, row, was, done, asked);
}

const bringBack = (c: Ctx, row: ActRow, was: Was) => [
	row.type
		? datedGone(c, row.on_date, row.type, ['off'])
		: c.db
				.prepare(`UPDATE av_sundays SET archived_at = NULL WHERE service_id = ?1`)
				.bind(row.service_id),
	touch(c, row.service_id),
	c.db
		.prepare(
			`UPDATE band_services SET archived_at = NULL, version = version + 1, updated_at = ?3,
			   updated_by = ?4 WHERE service_key IN ${IN(1)} AND archived_at = ?2`
		)
		.bind(list(was.bandKeys), row.at, c.at, c.by)
];

/** Only what is still empty is filled again, and nobody who has since said they are away. */
async function undoClear(
	c: Ctx,
	row: ActRow,
	was: Was,
	done: D1PreparedStatement,
	asked: string
): Promise<ActionResult> {
	const live = await c.db
		.prepare(
			`SELECT away, standby, learning FROM av_sundays WHERE service_id = ?1 AND archived_at IS NULL`
		)
		.bind(row.service_id)
		.first<{ away: string; standby: string; learning: string }>();
	if (!live || (row.type && offOn(row.type, row.on_date)))
		return invalid('That service has been deleted since. Bring it back first.');
	const [seats, people, band, order, dated] = await Promise.all([
		c.db
			.prepare(`SELECT slot, person FROM assignments WHERE service_id = ?1`)
			.bind(row.service_id)
			.all<{ slot: string; person: string }>(),
		c.db
			.prepare(`SELECT rota FROM av_people WHERE archived_at IS NOT NULL`)
			.all<{ rota: string }>(),
		c.db
			.prepare(
				`SELECT s.id, s.service_key AS key, s.person, s.version, EXISTS (
				   SELECT 1 FROM band_members m
				   WHERE m.rota = json_extract(x.value, '$[1]') AND m.archived_at IS NULL) AS member
				 FROM json_each(?1) x JOIN band_slots s ON s.id = json_extract(x.value, '$[0]')
				 WHERE s.archived_at IS NULL`
			)
			.bind(list(was.band))
			.all<{ id: number; key: string; person: string; version: number; member: number }>(),
		c.db
			.prepare(
				`SELECT version, archived_at FROM service_orders WHERE service_id = ?1 AND service = ?2`
			)
			.bind(row.service_id, serviceOf(row))
			.first<{ version: number; archived_at: string | null }>(),
		c.db
			.prepare(`SELECT field FROM date_changes WHERE on_date = ?1 AND type = ?2`)
			.bind(row.on_date, row.type || row.service_id)
			.all<{ field: string }>()
	]);
	const off = new Set([
		...live.away.split(',').map((n) => n.trim()),
		...people.results.map((p) => p.rota)
	]);
	const on = new Map(seats.results.map((s) => [s.slot, s.person]));
	on.set('standby', live.standby).set('learning', live.learning);
	const back = was.seats.filter(([slot, person]) => on.get(slot) === '' && !off.has(person));
	const bandBack = was.band.flatMap(([id, person, version]) => {
		const b = band.results.find((x) => x.id === id);
		return b && !b.person && b.member && b.version === version ? [{ id, person, key: b.key }] : [];
	});
	const missed = was.seats.length - back.length + was.band.length - bandBack.length;
	const orderBack = was.order && order?.archived_at && order.version === was.order.version;
	const has = new Set(dated.results.map((x) => x.field));
	const [first] = await c.db.batch([
		done,
		...back.flatMap(([slot, person, at, by]) => [
			// Their place as it was, with its own date: putting it back asks nobody again.
			seatWrite(c, row.service_id, slot, '', person, at, by),
			seatHistory(c, row.service_id, slot, '', person)
		]),
		...bandBack.flatMap((b) => bandWrite(c, b.id, '', b.person, 'seat-undo')),
		bandAnswers(
			c,
			bandBack.map((b) => [b.key, b.person]),
			row.at,
			null
		),
		...(orderBack
			? putAwayOrder(
					c.db,
					{
						serviceId: row.service_id,
						service: serviceOf(row),
						expectedVersion: order!.version,
						by: c.by
					},
					'restore',
					c.at
				)
			: []),
		...(was.dated ?? [])
			.filter((x) => !has.has(x.field))
			.map((x) => datedWrite(c, row.on_date, row.type || row.service_id, x)),
		...(was.notes ?? []).flatMap((n) => noteWrite(c, row.service_id, n.team, '', n.call_time)),
		...(was.bandRows ?? []).map((b) => bandTimes(c, { ...b, call_time: '', rehearsal_at: '' }, b)),
		touch(c, row.service_id)
	]);
	if (!changes(first)) return invalid('That is already undone.');
	const left = [
		missed
			? ` ${missed === 1 ? 'One place was' : `${missed} places were`} not filled again: somebody else is there now, or the person is away.`
			: '',
		was.order && !orderBack
			? ' The order was started again since, so that one stays. Its History has the old one.'
			: ''
	];
	return ok({ message: `Undone.${left.join('')}${asked}` });
}

// ---------- staying quiet ----------

/** How long after one of these the rota's changes may still be its own (the mirror is built at once). */
const QUIET_MS = 30 * 60_000;

/** The clears and deletes, and their undos, of the last half hour, for schedule-notices.ts. */
export async function recentActs(db: D1Database, now: Date): Promise<QuietAct[]> {
	const { results } = await db
		.prepare(
			`SELECT service_id, kind, was, undone_at FROM service_acts
			 WHERE kind != 'title' AND (at >= ?1 OR undone_at >= ?1) ORDER BY id`
		)
		.bind(new Date(now.getTime() - QUIET_MS).toISOString())
		.all<Pick<ActRow, 'service_id' | 'kind' | 'was' | 'undone_at'>>();
	return results.map((r) => ({
		kind: r.kind as QuietAct['kind'],
		serviceId: r.service_id,
		undone: !!r.undone_at,
		seats: (JSON.parse(r.was) as Was).seats.map(([slot, person]) => [slot, person])
	}));
}
