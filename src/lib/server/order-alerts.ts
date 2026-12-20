// Telling the people on a service that its order changed (docs/FEATURE-RULES.md "When the order
// changes"): the one writer of `service_order_alerts` and `service_order_seen`. An alert is made only
// by a leader's "Show" of a list people had already been shown, never by a draft, a first Show or a
// release. It points at two lines of the order's history, so what changed is worked out by the
// history's own comparison (`changeList`) and nowhere else. Nothing here sends email.
//
// People hear once the changes have settled (`settles_at`): the alert is then an item in their
// notifications, and the five-minute pull sends it to phones that asked (push.ts), as for any item.
import { changeList, type OrderChange } from '#lib/order-history.js';
import { countWords, hasBegun, isLate, settlesAt, type LateChange } from '#lib/order-late.js';
import { targetsOf, type OrderTarget } from '#lib/order-targets.js';
import { NOT_NEEDED, type Service } from '#lib/rota-types.js';
import { parseStoredItems, type ServiceItem } from '#lib/service-order.js';
import { editorKey, minutesOf } from '#lib/service-order-edit.js';
import { shortDay } from '#lib/search/dates.js';
import { allSlots, parseSlot } from '#lib/slots.js';
import { serviceIdOf } from '#lib/catalog.js';
import { serviceKey } from '#lib/band.js';
import { serviceTime, type ServiceName } from '#lib/team.js';
import { bandOn, bandSeatStates, listBandServices, type BandServiceView } from './band-rota.js';
import { getMeta, listPeople, servicesInRange } from './db.js';
import { getHubSettings } from './hub-settings.js';

// ---------- who is on a service ----------

/** The band service an order sits beside: the same row, Contemporary or Traditional, or its special. */
export function bandFor(t: OrderTarget, bands: readonly BandServiceView[]): BandServiceView | null {
	const live = bands.filter((b) => b.needed && b.serviceId === t.serviceId);
	if (t.special) return live.find((b) => b.kind === 'special') ?? null;
	if (t.service === 'Contemporary')
		return live.find((b) => b.key === serviceKey(t.serviceId, 'cont')) ?? null;
	if (t.service === 'Traditional')
		return live.find((b) => b.key === serviceKey(t.serviceId, 'trad')) ?? null;
	return null;
}

/** The rota names on seats of this order: the service's own seats and the whole day's. */
export function seatPeople(row: Service, t: OrderTarget): string[] {
	const slots = row.slots as Record<string, string | undefined>;
	const out: string[] = [];
	for (const k of allSlots(row.slots)) {
		const v = (slots[k] ?? '').trim();
		if (!v || v === NOT_NEEDED) continue;
		const seat = parseSlot(k);
		if (!seat) continue;
		const mine = t.special || seat.part === 'day' || serviceIdOf(seat.part) === t.service;
		if (mine) out.push(v);
	}
	return out;
}

/** Everyone on one service, by person key, each once: its seats, and band seats not said no to. */
export async function serviceCrew(
	db: D1Database,
	t: OrderTarget,
	rows: readonly Service[],
	band: boolean
): Promise<string[]> {
	const row = rows.find((r) => r.id === t.serviceId);
	const out = row ? seatPeople(row, t) : [];
	const seats = band
		? bandFor(t, await listBandServices(db, t.date, t.date).catch(() => []))
		: null;
	if (seats) {
		const states = await bandSeatStates(db, [seats]).catch(() => ({}) as Record<string, string>);
		for (const s of seats.seats)
			if (s.person && states[`${seats.key}|${s.positionId}|${s.seat}`] !== 'cant')
				out.push(s.person);
	}
	return [...new Set(out)];
}

// ---------- making one ----------

interface AlertRow {
	id: number;
	service_id: string;
	service: string;
	date: string;
	from_history: number;
	to_history: number;
	late: number;
	by_people: string;
	opened_at: string;
	at: string;
	settles_at: string;
}

const namesOf = (json: string): string[] => {
	try {
		const v: unknown = JSON.parse(json);
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
	} catch {
		return [];
	}
};

/** Every alert's changes, read from the history lines they point at, in one query. */
async function changesOf(
	db: D1Database,
	alerts: readonly AlertRow[]
): Promise<Map<number, OrderChange[]>> {
	const ids = [...new Set(alerts.flatMap((a) => [a.from_history, a.to_history]))];
	if (!ids.length) return new Map();
	const { results } = await db
		.prepare(
			`SELECT id, items FROM service_order_history WHERE id IN (SELECT value FROM json_each(?))`
		)
		.bind(JSON.stringify(ids))
		.all<{ id: number; items: string }>();
	const items = new Map<number, ServiceItem[]>(
		(results ?? []).map((r) => [r.id, parseStoredItems(r.items) ?? []])
	);
	return new Map(
		alerts.map((a) => [
			a.id,
			changeList(items.get(a.from_history) ?? [], items.get(a.to_history) ?? [])
		])
	);
}

/**
 * After a "Show": the people on that service are told what is different from what they were shown
 * last. Joins the alert still gathering, or the order's late one (which then asks for "Seen it"
 * again). `by` is the person who pressed Show, who is never told about their own change. Best
 * effort: a failure here never undoes the Show.
 */
export async function orderShown(
	db: D1Database,
	t: OrderTarget,
	by: string,
	now = new Date()
): Promise<void> {
	try {
		const { results } = await db
			.prepare(
				`SELECT id, items FROM service_order_history
				 WHERE service_id = ? AND service = ? AND kind = 'share' ORDER BY version DESC LIMIT 2`
			)
			.bind(t.serviceId, t.service)
			.all<{ id: number; items: string }>();
		const [shown, last] = results ?? [];
		if (!shown || !last) return; // The first time it is shown, there is nothing to have changed.
		if (!changeList(parseStoredItems(last.items) ?? [], parseStoredItems(shown.items) ?? []).length)
			return;
		const late = isLate(t.date, now, (await getHubSettings(db)).orderLateHour);
		const at = now.toISOString();
		const open = await db
			.prepare(
				`SELECT * FROM service_order_alerts WHERE service_id = ? AND service = ? AND late = ?
				   AND (late = 1 OR settles_at > ?) ORDER BY id DESC LIMIT 1`
			)
			.bind(t.serviceId, t.service, late ? 1 : 0, at)
			.first<AlertRow>();
		if (open) {
			// A late one keeps what changed since the cutoff together; its wait starts afresh once heard.
			const opened = open.settles_at > at ? open.opened_at : at;
			await db
				.prepare(
					`UPDATE service_order_alerts SET to_history = ?, by_people = ?, opened_at = ?, at = ?,
					   settles_at = ? WHERE id = ?`
				)
				.bind(
					shown.id,
					// Someone else's press after the first was heard is news to the first person too.
					JSON.stringify(
						open.settles_at > at ? [...new Set([...namesOf(open.by_people), by])] : [by]
					),
					opened,
					at,
					settlesAt(opened, now, late),
					open.id
				)
				.run();
			return;
		}
		await db
			.prepare(
				`INSERT INTO service_order_alerts (service_id, service, date, from_history, to_history, late,
				   by_people, opened_at, at, settles_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				t.serviceId,
				t.service,
				t.date,
				last.id,
				shown.id,
				late ? 1 : 0,
				JSON.stringify([by]),
				at,
				at,
				settlesAt(at, now, late)
			)
			.run();
	} catch (e) {
		console.error('order alert failed', e instanceof Error ? e.message : 'unknown');
	}
}

// ---------- reading them ----------

/** Alerts on these dates whose order is still shown, each with its service. */
async function alertsWith(
	db: D1Database,
	where: string,
	args: (string | number)[]
): Promise<{ alerts: AlertRow[]; rows: Service[]; targets: Map<string, OrderTarget> }> {
	const { results } = await db
		.prepare(
			`SELECT a.* FROM service_order_alerts a JOIN service_orders o
			   ON o.service_id = a.service_id AND o.service = a.service
			 WHERE o.shared_items IS NOT NULL AND o.archived_at IS NULL AND ${where}
			 ORDER BY a.id DESC LIMIT 60`
		)
		.bind(...args)
		.all<AlertRow>();
	const alerts = results ?? [];
	const dates = [...new Set(alerts.map((a) => a.date))];
	const rows = (await Promise.all(dates.map((d) => servicesInRange(db, d, d)))).flat();
	const targets = new Map(
		targetsOf(rows).map((t) => [editorKey(t.serviceId, t.service), t] as const)
	);
	return { alerts, rows, targets };
}

const targetOf = (targets: Map<string, OrderTarget>, a: AlertRow) =>
	targets.get(editorKey(a.service_id, a.service));

export interface OrderNotice {
	key: string;
	at: string;
	date: string;
	serviceId: string;
	service: string;
	title: string;
	/** What changed, one line each. */
	lines: string[];
	/** Counts only, for a phone. */
	counts: string;
	/** The alert to press "Seen it" on; null when nothing is asked. */
	seenId: number | null;
	/** Which change this is: "Seen it" names it, so one made since is never marked unread. */
	change: number;
}

/**
 * What this person is told: settled changes to an order they are on, until the service begins. One
 * already seen is dropped (the order itself still says it). One cheap read first, as this runs with
 * every page's notifications.
 */
export async function orderNotices(
	db: D1Database,
	person: string,
	today: string,
	now: Date
): Promise<OrderNotice[]> {
	const { alerts, rows, targets } = await alertsWith(db, `a.date >= ? AND a.settles_at <= ?`, [
		today,
		now.toISOString()
	]);
	if (!alerts.length || !person) return [];
	const [settings, meta, seen, changes] = await Promise.all([
		getHubSettings(db),
		getMeta(db),
		db
			.prepare(`SELECT alert_id, to_history FROM service_order_seen WHERE person = ?`)
			.bind(person)
			.all<{ alert_id: number; to_history: number }>(),
		changesOf(db, alerts)
	]);
	const mine = new Map((seen.results ?? []).map((s) => [s.alert_id, s.to_history]));
	const crews = new Map<string, Promise<string[]>>();
	const out: OrderNotice[] = [];
	for (const a of alerts) {
		const t = targetOf(targets, a);
		const what = changes.get(a.id) ?? [];
		if (!t || !what.length || mine.get(a.id) === a.to_history) continue;
		if (namesOf(a.by_people).includes(person)) continue;
		const time = t.special
			? null
			: serviceTime(meta?.setup ?? null, t.service as ServiceName, t.date, false);
		if (hasBegun(t.date, minutesOf(time), now)) continue;
		const k = editorKey(t.serviceId, t.service);
		if (!crews.has(k)) crews.set(k, serviceCrew(db, t, rows, bandOn(settings)));
		if (!(await crews.get(k)!).includes(person)) continue;
		out.push({
			key: `order-change:${a.id}:${a.to_history}`,
			at: a.settles_at,
			date: t.date,
			serviceId: t.serviceId,
			service: t.service,
			title: `${t.title} order ${a.late ? 'changed late' : 'changed'}, ${shortDay(t.date)}`,
			lines: what.map((c) => c.words),
			counts: countWords(what),
			seenId: a.late ? a.id : null,
			change: a.to_history
		});
	}
	return out;
}

/**
 * The late changes of one date's orders, by `editorKey`: what changed since the cutoff, whether
 * this person is asked to press "Seen it", and, for a leader, who has and has not.
 */
export async function lateChanges(
	db: D1Database,
	date: string,
	viewer: { person: string; acting: boolean; leads: boolean },
	today: string
): Promise<Record<string, LateChange>> {
	const { alerts, rows, targets } = await alertsWith(db, `a.date = ? AND a.late = 1`, [date]);
	if (!alerts.length) return {};
	const [settings, changes, people, seen] = await Promise.all([
		getHubSettings(db),
		changesOf(db, alerts),
		viewer.leads ? listPeople(db) : Promise.resolve([]),
		db
			.prepare(
				`SELECT alert_id, person, to_history FROM service_order_seen
				 WHERE alert_id IN (SELECT value FROM json_each(?))`
			)
			.bind(JSON.stringify(alerts.map((a) => a.id)))
			.all<{ alert_id: number; person: string; to_history: number }>()
	]);
	const guests = viewer.leads ? await guestNames(db) : new Map<string, string>();
	const first = (key: string) =>
		(guests.get(key) ?? people.find((p) => p.rota === key)?.full ?? key).trim().split(/\s+/)[0] ||
		'Someone';
	const out: Record<string, LateChange> = {};
	for (const a of alerts) {
		const t = targetOf(targets, a);
		const what = changes.get(a.id) ?? [];
		if (!t || !what.length) continue;
		const by = namesOf(a.by_people);
		const crew = (await serviceCrew(db, t, rows, bandOn(settings))).filter((p) => !by.includes(p));
		const has = new Set(
			(seen.results ?? [])
				.filter((s) => s.alert_id === a.id && s.to_history === a.to_history)
				.map((s) => s.person)
		);
		const me = !viewer.acting && crew.includes(viewer.person);
		out[editorKey(t.serviceId, t.service)] ??= {
			alertId: a.id,
			change: a.to_history,
			at: a.at,
			words: what.map((c) => c.words),
			ids: [...new Set(what.filter((c) => c.kind !== 'removed').map((c) => c.id))],
			ask: me && !has.has(viewer.person) && date >= today,
			seen: me && has.has(viewer.person),
			people: viewer.leads
				? crew
						.map((p) => ({ name: first(p), seen: has.has(p) }))
						.sort((x, y) => Number(x.seen) - Number(y.seen) || x.name.localeCompare(y.name))
				: null
		};
	}
	return out;
}

/** Names of people who sign in without a rota row, by their key. */
async function guestNames(db: D1Database): Promise<Map<string, string>> {
	const { results } = await db
		.prepare(`SELECT id, name FROM "user"`)
		.all<{ id: string; name: string | null }>()
		.catch(() => ({ results: [] }));
	return new Map((results ?? []).map((u) => [`guest:${u.id}`, u.name ?? '']));
}

/**
 * "Seen it": this person has read the late change as it stands now. Only someone on the service, for
 * themselves, before its day is over; pressing again is fine. `change` is the change they were
 * looking at: when another has been shown since, nothing is marked. False when nothing was.
 */
export async function markSeen(
	db: D1Database,
	person: string,
	alertId: number,
	change: number,
	today: string,
	now = new Date()
): Promise<boolean> {
	if (!person || !Number.isInteger(alertId)) return false;
	const { alerts, rows, targets } = await alertsWith(
		db,
		`a.id = ? AND a.late = 1 AND a.date >= ?`,
		[alertId, today]
	);
	const a = alerts[0];
	const t = a && targetOf(targets, a);
	if (!t || a.to_history !== change) return false;
	const band = bandOn(await getHubSettings(db));
	if (!(await serviceCrew(db, t, rows, band)).includes(person)) return false;
	await db
		.prepare(
			`INSERT INTO service_order_seen (alert_id, person, to_history, at) VALUES (?, ?, ?, ?)
			 ON CONFLICT (alert_id, person) DO UPDATE SET to_history = excluded.to_history, at = excluded.at`
		)
		.bind(a.id, person, a.to_history, now.toISOString())
		.run();
	return true;
}
