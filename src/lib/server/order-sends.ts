// Sending the order of service (docs/SERVICE-PAGE-PLAN.md section 4 "The send", slice 9): the one
// writer of `service_order_sends` and `service_order_people` (migration 0238).
//
// A row in `service_order_sends` is written ONLY by a leader's press of "Send" (order-actions.ts
// `applySendAction`, which asks `worship.manage`). Nothing else makes one: no schedule, no share,
// no background job. The 5-minute pull (order-mail.ts) reads the rows a press wrote and emails the
// people the leader reviewed, then marks the row done. A press twice for the same version of the
// order is one row (the unique index). Fail closed: a row records whether every switch was on at the
// press (`mail_on`), and the pull stops (`stopOrderSend`) any row it may no longer deliver instead of
// letting it wait for a switch to come back. Audit rows carry ids and counts only, never a name.
import { parseStoredItems, type ServiceItem } from '#lib/service-order.js';
import type { StopReason } from '#lib/order-send.js';
import { audit } from './db.js';

/** A press the pull has not picked up within this many minutes is stopped, never sent late. */
export const PICKUP_MINUTES = 30;
/** At most this many emails go in one pull; the rest wait for the next one. */
export const BATCH = 25;
/** The sender's own line on the email. */
export const NOTE_MAX = 300;

export interface OrderSend {
	id: string;
	serviceId: string;
	service: string;
	orderVersion: number;
	items: ServiceItem[];
	/** Person keys as the leader reviewed them; never an address. */
	people: string[];
	recipients: number;
	note: string;
	test: boolean;
	/** Every switch was on when it was pressed. A row with this false is never delivered. */
	mailOn: boolean;
	by: string;
	at: string;
	startedAt: string | null;
	doneAt: string | null;
	cancelledAt: string | null;
	/** Stopped before it could go (never delivered later), and why. */
	stoppedAt: string | null;
	stopReason: string | null;
}

interface SendRow {
	id: string;
	service_id: string;
	service: string;
	order_version: number;
	items: string;
	people: string;
	recipients: number;
	note: string;
	test: number;
	mail_on: number;
	by_person: string;
	at: string;
	started_at: string | null;
	done_at: string | null;
	cancelled_at: string | null;
	stopped_at: string | null;
	stop_reason: string | null;
}

function keysOf(json: string): string[] {
	try {
		const v = JSON.parse(json) as unknown;
		return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : [];
	} catch {
		return [];
	}
}

const toSend = (r: SendRow): OrderSend => ({
	id: r.id,
	serviceId: r.service_id,
	service: r.service,
	orderVersion: r.order_version,
	items: parseStoredItems(r.items) ?? [],
	people: keysOf(r.people),
	recipients: r.recipients,
	note: r.note,
	test: !!r.test,
	mailOn: r.mail_on === 1,
	by: r.by_person,
	at: r.at,
	startedAt: r.started_at,
	doneAt: r.done_at,
	cancelledAt: r.cancelled_at,
	stoppedAt: r.stopped_at,
	stopReason: r.stop_reason
});

const nowIso = (now?: Date) => (now ?? new Date()).toISOString();

/** A one-line note from the sender: line breaks become spaces, at most NOTE_MAX characters. */
export const cleanNote = (v: unknown): string =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, NOTE_MAX);

export async function getOrderSend(db: D1Database, id: string): Promise<OrderSend | null> {
	const r = await db
		.prepare(`SELECT * FROM service_order_sends WHERE id = ?`)
		.bind(id)
		.first<SendRow>();
	return r ? toSend(r) : null;
}

/** The latest send of each order on these rows that a leader did not cancel (a stopped one counts:
 *  the editor says "Not sent" and why), keyed `serviceId|service`. */
export async function latestSendsFor(
	db: D1Database,
	serviceIds: readonly string[]
): Promise<Map<string, OrderSend>> {
	const out = new Map<string, OrderSend>();
	if (!serviceIds.length) return out;
	const { results } = await db
		.prepare(
			`SELECT * FROM service_order_sends
			 WHERE service_id IN (SELECT value FROM json_each(?)) AND cancelled_at IS NULL
			 ORDER BY at`
		)
		.bind(JSON.stringify([...new Set(serviceIds)]))
		.all<SendRow>();
	for (const r of results ?? []) out.set(`${r.service_id}|${r.service}`, toSend(r));
	return out;
}

export type RecordSend = { ok: true; send: OrderSend } | { ok: false; problem: 'twice' };

/**
 * Stores one press of "Send". One guarded insert: a second press for the same version of the order
 * (a double tap, two tabs, a race) changes nothing and answers `twice`. Sends nothing itself.
 */
export async function recordOrderSend(
	db: D1Database,
	i: {
		serviceId: string;
		service: string;
		orderVersion: number;
		items: ServiceItem[];
		people: string[];
		note: string;
		test: boolean;
		/** Every switch was on at the press (order-mail.ts `orderMailState`). */
		mailOn: boolean;
		by: string;
	},
	now?: Date
): Promise<RecordSend> {
	const id = crypto.randomUUID();
	const people = [...new Set(i.people)];
	const r = await db
		.prepare(
			`INSERT OR IGNORE INTO service_order_sends
			   (id, service_id, service, order_version, items, people, recipients, note, test, mail_on, by_person, at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			i.serviceId,
			i.service,
			i.orderVersion,
			JSON.stringify(i.items),
			JSON.stringify(people),
			people.length,
			cleanNote(i.note),
			i.test ? 1 : 0,
			i.mailOn ? 1 : 0,
			i.by,
			nowIso(now)
		)
		.run();
	if (!r.meta.changes) return { ok: false, problem: 'twice' };
	await audit(db, i.by, 'order.send', {
		send: id,
		serviceId: i.serviceId,
		service: i.service,
		version: i.orderVersion,
		recipients: people.length,
		test: i.test
	}).catch(() => {});
	return { ok: true, send: (await getOrderSend(db, id))! };
}

/** "Cancel": only before the pull has started it. False when it had already started or gone. */
export async function cancelOrderSend(
	db: D1Database,
	i: { id: string; serviceId: string; service: string; by: string },
	now?: Date
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE service_order_sends SET cancelled_at = ?
			 WHERE id = ? AND service_id = ? AND service = ?
			   AND started_at IS NULL AND done_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL`
		)
		.bind(nowIso(now), i.id, i.serviceId, i.service)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, i.by, 'order.send.cancel', {
		send: i.id,
		serviceId: i.serviceId,
		service: i.service
	}).catch(() => {});
	return true;
}

/**
 * Presses still open: not cancelled, stopped or finished. Every one of them, however old: the pull
 * checks each (order-mail.ts `stopReason`) and stops what it may not deliver, so none lies waiting.
 */
export async function pendingOrderSends(db: D1Database): Promise<OrderSend[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM service_order_sends
			 WHERE done_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL ORDER BY at`
		)
		.all<SendRow>();
	return (results ?? []).map(toSend);
}

/** The pull has begun this send: "Cancel" no longer works. False when it was cancelled first. */
export async function startOrderSend(db: D1Database, id: string, now: Date): Promise<boolean> {
	await db
		.prepare(
			`UPDATE service_order_sends SET started_at = ?
			 WHERE id = ? AND started_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL`
		)
		.bind(now.toISOString(), id)
		.run();
	const row = await getOrderSend(db, id);
	return !!row && !row.cancelledAt && !row.doneAt && !row.stoppedAt;
}

/**
 * Stops a press for good: the pull will never deliver it (not picked up in time, the service passed,
 * the order changed, a switch went off, test mode gone). The leader may press again. Audited.
 */
export async function stopOrderSend(
	db: D1Database,
	id: string,
	reason: StopReason,
	now: Date
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE service_order_sends SET stopped_at = ?, stop_reason = ?
			 WHERE id = ? AND done_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL`
		)
		.bind(now.toISOString(), reason, id)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, 'hub', 'order.send.stop', { send: id, reason }).catch(() => {});
	return true;
}

/** A full pass left nobody to email: the send is finished. */
export async function finishOrderSend(db: D1Database, id: string, now: Date): Promise<void> {
	await db
		.prepare(`UPDATE service_order_sends SET done_at = ? WHERE id = ? AND done_at IS NULL`)
		.bind(now.toISOString(), id)
		.run();
}

/** How many order emails went for one send (a count; the rows hold person keys, never addresses). */
export async function sentCount(db: D1Database, id: string): Promise<number> {
	const r = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM member_mail WHERE kind IN ('order', 'order-test') AND ref = ? AND state = 'sent'`
		)
		.bind(id)
		.first<{ n: number }>();
	return r?.n ?? 0;
}

// ---------- always and never ----------

export type PersonMode = 'always' | 'never';

export interface PersonRule {
	person: string;
	mode: PersonMode;
	by: string;
	at: string;
}

/** The live "Always include" and "Never include" rows. Empty until a leader fills it in. */
export async function orderPeopleRules(db: D1Database): Promise<PersonRule[]> {
	const { results } = await db
		.prepare(
			`SELECT person, mode, by_person, at FROM service_order_people WHERE ended_at IS NULL ORDER BY at`
		)
		.all<{ person: string; mode: PersonMode; by_person: string; at: string }>();
	return (results ?? []).map((r) => ({
		person: r.person,
		mode: r.mode,
		by: r.by_person,
		at: r.at
	}));
}

/**
 * Keeps someone in or out of every order email, or (mode null) back to the usual rule. Ends the live
 * row first, so there is one live row a person and the old ones stay as history.
 */
export async function setOrderPerson(
	db: D1Database,
	i: { person: string; mode: PersonMode | null; by: string },
	now?: Date
): Promise<void> {
	const person = i.person.trim();
	if (!person) return;
	const at = nowIso(now);
	const end = db
		.prepare(
			`UPDATE service_order_people SET ended_at = ? WHERE lower(person) = lower(?) AND ended_at IS NULL`
		)
		.bind(at, person);
	if (i.mode)
		await db.batch([
			end,
			db
				.prepare(
					`INSERT INTO service_order_people (person, mode, by_person, at) VALUES (?, ?, ?, ?)`
				)
				.bind(person, i.mode, i.by, at)
		]);
	else await end.run();
	await audit(db, i.by, 'order.people', { mode: i.mode ?? 'usual' }).catch(() => {});
}
