// Web push on the server: the switch, each person's devices, and `sendPush`, the one place a
// notification leaves from. It reads the same sources as the bell (for-you.ts), so whatever
// is read or answered in the hub is not pushed, and it is only ever called from verified or
// signed-in paths (the 5-minute pull and server actions), inside waitUntil (push-run.ts).
// Never log an endpoint, a key or a payload. docs/REFERENCE.md "Install and push".
//
// OFF unless BOTH the VAPID secrets exist AND an admin has switched it on (/admin/switches).
// App-owned tables (migrations/0070); the person is always personKey(locals).
import {
	allowedEndpoint,
	churchTime,
	DAILY_CAP,
	isPushMode,
	isQuiet,
	childItem,
	messageFor,
	pushable,
	sampleMessages,
	TAG
} from '#lib/push-rules.js';
import { ACTING_ROLE } from '#lib/capabilities.js';
import type { PushMode } from '#lib/push-rules.js';
import { kindMeta, type NoticeItem } from '#lib/notices.js';
import { deviceName } from '#lib/devices.js';
import { todayIso } from './db.js';
import { FOR_YOU_SOURCES, forYou, formLinks, noticePrefs, type ForYouViewer } from './for-you.js';
import { formsInApp } from './forms.js';
import { narrowChatPush, recentPushedRooms } from './chat-notify.js';
import { currentRun } from './live.js';
import { getHubSettings } from './hub-settings.js';
import { personKey } from './person-key.js';
import { pushRequest, validKeys, type VapidKeys } from './push-crypto.js';
import { takeSelfLimit } from './self-limits.js';
import { accessByEmail, accessForChild } from './sign-in-access.js';

export interface PushEnv {
	VAPID_PUBLIC_KEY?: string;
	VAPID_PRIVATE_KEY?: string;
	/** Optional "mailto:..." for the push services; the hub's own address when unset. */
	VAPID_SUBJECT?: string;
	PUBLIC_ORIGIN?: string;
	ADMIN_EMAILS?: string;
	FORMS_IN_APP?: string;
}

export interface PushDeps {
	db: D1Database;
	env: PushEnv;
	fetcher?: typeof fetch;
	now?: Date;
}

/** The most devices one person keeps, and people looked at in one run (the rest go next run). */
export const DEVICE_CAP = 10;
export const PEOPLE_PER_RUN = 15;
/** A device the push service says is gone (404 or 410) this many times is removed. */
export const GONE_LIMIT = 2;
/** A message the push service could not deliver yet is kept this long. */
const TTL_SECONDS = 24 * 60 * 60;

export const PUSH_SOURCES = FOR_YOU_SOURCES.filter((s) => kindMeta(s.kind).push);

export function vapidFrom(env: PushEnv): VapidKeys | null {
	const publicKey = env.VAPID_PUBLIC_KEY?.trim();
	const privateKey = env.VAPID_PRIVATE_KEY?.trim();
	const subject = env.VAPID_SUBJECT?.trim() || env.PUBLIC_ORIGIN?.trim();
	if (!publicKey || !privateKey || !subject) return null;
	return { publicKey, privateKey, subject };
}

// ---------- the switch ----------

export interface PushSetting {
	mode: PushMode;
	testPerson: string;
	updatedAt: string;
	updatedBy: string;
}

export async function pushSetting(db: D1Database): Promise<PushSetting> {
	const r = await db
		.prepare(`SELECT mode, test_person, updated_at, updated_by FROM push_settings WHERE id = 1`)
		.first<{ mode: string; test_person: string; updated_at: string; updated_by: string }>();
	return r && isPushMode(r.mode)
		? { mode: r.mode, testPerson: r.test_person, updatedAt: r.updated_at, updatedBy: r.updated_by }
		: { mode: 'off', testPerson: '', updatedAt: '', updatedBy: '' };
}

/** 'test' sends to `person` only. The caller has checked `push.manage`. */
export async function setPushMode(
	db: D1Database,
	mode: PushMode,
	person: string,
	by: string,
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO push_settings (id, mode, test_person, updated_at, updated_by)
			 VALUES (1, ?, ?, ?, ?)
			 ON CONFLICT (id) DO UPDATE SET mode = excluded.mode, test_person = excluded.test_person,
				updated_at = excluded.updated_at, updated_by = excluded.updated_by`
		)
		.bind(mode, mode === 'test' ? person : '', now.toISOString(), by)
		.run();
}

const openTo = (s: PushSetting, person: string) =>
	s.mode === 'on' || (s.mode === 'test' && s.testPerson === person);

export interface PushStatus {
	/** The VAPID secrets are set. */
	keys: boolean;
	mode: PushMode;
	/** This person may switch notifications on and be sent them. */
	on: boolean;
	/** What the browser subscribes with; null unless `on`, so nothing can subscribe. */
	publicKey: string | null;
}

export async function pushStatus(
	db: D1Database,
	env: PushEnv,
	person: string
): Promise<PushStatus> {
	const vapid = vapidFrom(env);
	const setting = await pushSetting(db);
	const on = !!vapid && !!person && openTo(setting, person);
	return {
		keys: !!vapid,
		mode: setting.mode,
		on,
		publicKey: on ? vapid.publicKey : null
	};
}

// ---------- devices ----------

export async function endpointId(endpoint: string): Promise<string> {
	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
	return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface Device {
	id: string;
	label: string;
	createdAt: string;
	lastSuccessAt: string | null;
}

export async function devicesFor(db: D1Database, person: string): Promise<Device[]> {
	const { results } = await db
		.prepare(
			`SELECT id, label, created_at, last_success_at FROM push_subscriptions
			 WHERE person = ? ORDER BY created_at`
		)
		.bind(person)
		.all<{ id: string; label: string; created_at: string; last_success_at: string | null }>();
	return results.map((r) => ({
		id: r.id,
		label: r.label,
		createdAt: r.created_at,
		lastSuccessAt: r.last_success_at
	}));
}

export interface Who {
	/** personKey(locals). */
	person: string;
	userId: string;
	sessionId: string;
	userAgent: string | null;
}

export type SubscribeResult =
	{ ok: true; id: string } | { ok: false; reason: 'off' | 'invalid' | 'limit' };

/**
 * Store one device for the signed-in person. Refused while push is not on for them. A device
 * that was someone else's moves to whoever is signed in on it now. On a person's first device,
 * whatever is already waiting is marked as dealt with, so switching on does not set off a pile.
 */
export async function subscribe(
	deps: PushDeps,
	who: Who,
	input: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
): Promise<SubscribeResult> {
	const { db, env } = deps;
	const now = (deps.now ?? new Date()).toISOString();
	if (!(await pushStatus(db, env, who.person)).on) return { ok: false, reason: 'off' };
	const p256dh = input.keys?.p256dh;
	const auth = input.keys?.auth;
	if (
		!who.sessionId ||
		!allowedEndpoint(input.endpoint) ||
		typeof p256dh !== 'string' ||
		typeof auth !== 'string' ||
		!(await validKeys({ p256dh, auth }))
	)
		return { ok: false, reason: 'invalid' };
	// A few new devices a day is plenty; more is a script, not a person.
	if (!(await takeSelfLimit(db, 'push', who.person, churchTime(deps.now ?? new Date()).day)))
		return { ok: false, reason: 'limit' };
	const endpoint = input.endpoint;
	const id = await endpointId(endpoint);
	const first = (await devicesFor(db, who.person)).length === 0;
	if (first) {
		const waiting = await waitingFor(deps, who.userId);
		if (waiting?.items.length) await claim(db, who.person, waiting.items, now);
	}
	await db
		.prepare(
			`INSERT INTO push_subscriptions
				(id, person, user_id, session_id, endpoint, p256dh, auth, label, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
			 ON CONFLICT (endpoint) DO UPDATE SET person = excluded.person, user_id = excluded.user_id,
				session_id = excluded.session_id, p256dh = excluded.p256dh, auth = excluded.auth,
				label = excluded.label, failure_count = 0`
		)
		.bind(
			id,
			who.person,
			who.userId,
			who.sessionId,
			endpoint,
			p256dh,
			auth,
			deviceName(who.userAgent),
			now
		)
		.run();
	await db
		.prepare(
			`DELETE FROM push_subscriptions WHERE person = ? AND id NOT IN
			 (SELECT id FROM push_subscriptions WHERE person = ? ORDER BY created_at DESC LIMIT ?)`
		)
		.bind(who.person, who.person, DEVICE_CAP)
		.run();
	return { ok: true, id };
}

/** Switch one of your own devices off. */
export async function unsubscribe(db: D1Database, person: string, id: string): Promise<void> {
	await db
		.prepare(`DELETE FROM push_subscriptions WHERE id = ? AND person = ?`)
		.bind(id, person)
		.run();
}

/** Signing out of a sign-in takes its device with it. */
export async function removeForSession(db: D1Database, sessionId: string): Promise<void> {
	if (!sessionId) return;
	await db.prepare(`DELETE FROM push_subscriptions WHERE session_id = ?`).bind(sessionId).run();
}

/** "Sign out other devices": every device but this sign-in's. */
export async function removeOtherSessions(
	db: D1Database,
	userId: string,
	keepSessionId: string
): Promise<void> {
	if (!userId) return;
	await db
		.prepare(`DELETE FROM push_subscriptions WHERE user_id = ? AND session_id != ?`)
		.bind(userId, keepSessionId)
		.run();
}

// ---------- sending ----------

/**
 * The viewer behind a stored device, from the data as it is NOW: a role taken away or a
 * person taken off the rota is honoured before anything is sent. Null = no access any more.
 */
async function viewerFor(
	deps: PushDeps,
	userId: string
): Promise<(ForYouViewer & { key: string; children: string[] }) | null> {
	const user = await deps.db
		.prepare(`SELECT email FROM "user" WHERE id = ?`)
		.bind(userId)
		.first<{ email: string }>();
	if (!user) return null;
	const who = await accessByEmail(deps.db, user.email, deps.env.ADMIN_EMAILS);
	if (!who) return null;
	const now = deps.now ?? new Date();
	return {
		rota: who.name,
		key: personKey({ role: who.role, rota: who.name, user: { id: userId } }),
		roles: who.roles,
		today: todayIso(now),
		now: now.toISOString(),
		forms: formLinks(formsInApp(deps.env), (await getHubSettings(deps.db)).trainingFormUrl),
		owner: {},
		children: who.children ?? []
	};
}

/**
 * A guardian's device also carries the pushable notices of each linked child, as the child sees
 * them while acted for (the same trimmed capabilities: no chat, nothing of a leader's), worded
 * "<first name>: ..." by push-rules.ts. They share the guardian's quiet hours, daily cap and
 * preferences, because the device owner is the guardian. Never throws: a child who cannot be read
 * is skipped.
 */
async function childNotices(
	deps: PushDeps,
	v: ForYouViewer & { key: string; children: string[] }
): Promise<NoticeItem[]> {
	const out: NoticeItem[] = [];
	for (const rota of v.children) {
		try {
			const a = await accessForChild(deps.db, rota, deps.env.ADMIN_EMAILS);
			if (!a) continue;
			const list = await forYou(
				deps.db,
				{
					rota: a.name,
					key: personKey({ role: a.role, rota: a.name, user: null }),
					roles: [...a.roles, ACTING_ROLE],
					today: v.today,
					now: v.now,
					forms: v.forms,
					owner: {}
				},
				PUSH_SOURCES,
				{ everything: true }
			);
			for (const i of list.items.filter(pushable))
				if (!i.kind.startsWith('chat-')) out.push(childItem(i, a.name));
		} catch {
			// A child who cannot be read adds nothing.
		}
	}
	return out;
}

/** Everything unread of the person's that may be pushed. */
async function waitingFor(
	deps: PushDeps,
	userId: string
): Promise<{ key: string; items: NoticeItem[] } | null> {
	const v = await viewerFor(deps, userId);
	if (!v) return null;
	const list = await forYou(deps.db, v, PUSH_SOURCES, { everything: true });
	const now = deps.now ?? new Date();
	const ready = [...list.items.filter(pushable), ...(await childNotices(deps, v))];
	// Chat: nothing buzzes during a live run except a mention in that Sunday's crew room, and one
	// push per room per few minutes (chat-notify.ts). The rest stay unread and wait.
	const hasChat = ready.some((i) => i.kind.startsWith('chat-'));
	const items = hasChat
		? narrowChatPush(ready, {
				live: (await currentRun(deps.db, now).catch(() => null))?.state === 'live',
				recentRooms: await recentPushedRooms(deps.db, v.key, now)
			})
		: ready;
	return { key: v.key, items };
}

/** Take items for this run; the ones already taken (by an earlier or parallel run) drop out. */
async function claim(
	db: D1Database,
	person: string,
	items: readonly NoticeItem[],
	now: string
): Promise<NoticeItem[]> {
	const mine: NoticeItem[] = [];
	for (const item of items) {
		const r = await db
			.prepare(
				`INSERT INTO push_items (person, item, at) VALUES (?, ?, ?)
				 ON CONFLICT (person, item) DO NOTHING`
			)
			.bind(person, item.key, now)
			.run();
		if (r.meta.changes) mine.push(item);
	}
	return mine;
}

const release = (db: D1Database, person: string, items: readonly NoticeItem[]) =>
	db.batch(
		items.map((i) =>
			db.prepare(`DELETE FROM push_items WHERE person = ? AND item = ?`).bind(person, i.key)
		)
	);

interface SubRow {
	id: string;
	person: string;
	user_id: string;
	endpoint: string;
	p256dh: string;
	auth: string;
}

type Delivery = 'sent' | 'gone' | 'later' | 'refused';

async function deliver(
	deps: PushDeps,
	vapid: VapidKeys,
	sub: SubRow,
	payload: object
): Promise<Delivery> {
	const { db } = deps;
	const now = deps.now ?? new Date();
	let status = 0;
	try {
		const { url, init } = await pushRequest(sub, JSON.stringify(payload), vapid, {
			ttl: TTL_SECONDS,
			// Real sends all share one tag, so a newer one replaces an older one still waiting.
			topic: (payload as { tag?: string }).tag ?? TAG,
			urgency: 'high',
			now: now.getTime()
		});
		status = (await (deps.fetcher ?? fetch)(url, init)).status;
	} catch {
		// The error text could carry the endpoint, so it is not logged.
		console.warn('[push] a send failed before the push service answered');
		return 'later';
	}
	if (status >= 200 && status < 300) {
		await db
			.prepare(`UPDATE push_subscriptions SET last_success_at = ?, failure_count = 0 WHERE id = ?`)
			.bind(now.toISOString(), sub.id)
			.run();
		return 'sent';
	}
	if (status === 404 || status === 410) {
		await db.batch([
			db
				.prepare(`UPDATE push_subscriptions SET failure_count = failure_count + 1 WHERE id = ?`)
				.bind(sub.id),
			db
				.prepare(`DELETE FROM push_subscriptions WHERE id = ? AND failure_count >= ?`)
				.bind(sub.id, GONE_LIMIT)
		]);
		return 'gone';
	}
	console.warn(`[push] the push service answered ${status}`);
	return status === 429 || status >= 500 ? 'later' : 'refused';
}

export interface SendResult {
	/** Notifications that reached at least one device. */
	people: number;
}

async function sendOne(
	deps: PushDeps,
	vapid: VapidKeys,
	person: string,
	subs: SubRow[]
): Promise<boolean> {
	const { db } = deps;
	const now = deps.now ?? new Date();
	const { day } = churchTime(now);
	// Only devices whose sign-in still is this person.
	const live: SubRow[] = [];
	let userId = '';
	for (const sub of subs) {
		const v = await viewerFor(deps, sub.user_id);
		if (v && v.key === person) {
			live.push(sub);
			userId = sub.user_id;
		} else await unsubscribe(db, person, sub.id);
	}
	if (!live.length) return false;
	// Hold one of today's sends first, in ONE guarded insert: two runs at once can never both
	// pass the cap. At the cap the items stay waiting and go tomorrow, if still unread.
	const id = crypto.randomUUID();
	const held = await db
		.prepare(
			`INSERT INTO push_sends (id, person, day, sent_at) SELECT ?1, ?2, ?3, ?4
			 WHERE (SELECT COUNT(*) FROM push_sends WHERE person = ?2 AND day = ?3)
			 + (SELECT COUNT(*) FROM member_mail WHERE day = ?3 AND person = lower(?2) AND capped = 1) < ?5`
		)
		.bind(id, person, day, now.toISOString(), DAILY_CAP)
		.run();
	if (!held.meta.changes) return false;
	const letGo = () => db.prepare(`DELETE FROM push_sends WHERE id = ?`).bind(id).run();
	const waiting = await waitingFor(deps, userId);
	const prefs = waiting?.items.length ? await noticePrefs(db, person) : null;
	const wanted = prefs ? waiting!.items.filter((i) => prefs[kindMeta(i.kind).group].push) : [];
	const fresh = wanted.length ? await claim(db, person, wanted, now.toISOString()) : [];
	if (!fresh.length) {
		await letGo();
		return false;
	}
	// A newer notification replaces the one on the phone, so it also counts what that one
	// carried and is still unread (never what was only waiting when the device joined).
	const { results: told } = await db
		.prepare(`SELECT item FROM push_items WHERE person = ? AND sent = 1`)
		.bind(person)
		.all<{ item: string }>();
	const carried = new Set(told.map((r) => r.item));
	const message = messageFor(fresh, fresh.length + wanted.filter((i) => carried.has(i.key)).length);
	const results: Delivery[] = [];
	for (const sub of live)
		results.push(await deliver(deps, vapid, sub, { ...message, tag: TAG, id, at: now.getTime() }));
	if (results.includes('sent')) {
		await db.batch(
			fresh.map((i) =>
				db
					.prepare(`UPDATE push_items SET sent = 1 WHERE person = ? AND item = ?`)
					.bind(person, i.key)
			)
		);
		return true;
	}
	await letGo();
	// Nothing got through, but it may next time: let the items be picked up again.
	if (results.includes('later')) await release(db, person, fresh);
	return false;
}

/**
 * Send whatever is waiting, to `people` or to everyone with a device. NEVER throws. Does
 * nothing while push is off or in quiet hours (the items wait for the next run).
 */
export async function sendPush(
	deps: PushDeps,
	opts: { people?: readonly string[] } = {}
): Promise<SendResult> {
	const result: SendResult = { people: 0 };
	try {
		const { db } = deps;
		const vapid = vapidFrom(deps.env);
		if (!vapid) return result;
		const setting = await pushSetting(db);
		const now = deps.now ?? new Date();
		if (setting.mode === 'off' || isQuiet(now)) return result;
		const { results } = await db
			.prepare(
				`SELECT id, person, user_id, endpoint, p256dh, auth FROM push_subscriptions
				 ORDER BY checked_at, person`
			)
			.all<SubRow>();
		const byPerson = new Map<string, SubRow[]>();
		for (const sub of results) {
			if (!openTo(setting, sub.person)) continue;
			if (opts.people && !opts.people.includes(sub.person)) continue;
			byPerson.set(sub.person, [...(byPerson.get(sub.person) ?? []), sub]);
		}
		for (const [person, subs] of [...byPerson].slice(0, PEOPLE_PER_RUN)) {
			try {
				await db
					.prepare(`UPDATE push_subscriptions SET checked_at = ? WHERE person = ?`)
					.bind(now.toISOString(), person)
					.run();
				if (await sendOne(deps, vapid, person, subs)) result.people++;
			} catch (e) {
				console.error('[push] one person failed', (e as Error).name);
			}
		}
		const before = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
		await db.batch([
			db.prepare(`DELETE FROM push_items WHERE at < ?`).bind(before(180)),
			db.prepare(`DELETE FROM push_sends WHERE sent_at < ?`).bind(before(90))
		]);
	} catch (e) {
		console.error('[push] run failed', (e as Error).name);
	}
	return result;
}

/**
 * "Send me a test": to the signed-in admin's own devices and nobody else's, whatever the hour.
 * Not counted in the caps or the Reach numbers.
 */
export async function sendTest(
	deps: PushDeps,
	person: string
): Promise<{ ok: boolean; message: string }> {
	const status = await pushStatus(deps.db, deps.env, person);
	const vapid = vapidFrom(deps.env);
	if (!vapid || !status.on)
		return { ok: false, message: 'Switch on "Test on my devices" or "On for everyone" first.' };
	const { results } = await deps.db
		.prepare(
			`SELECT id, person, user_id, endpoint, p256dh, auth FROM push_subscriptions WHERE person = ?`
		)
		.bind(person)
		.all<SubRow>();
	if (!results.length)
		return {
			ok: false,
			message: 'None of your devices has notifications on. Switch them on in Settings first.'
		};
	let sent = 0;
	for (const sub of results) {
		const r = await deliver(deps, vapid, sub, {
			title: 'Test notification',
			body: 'Notifications from the hub reach this device.',
			url: '/my/settings#phone',
			tag: TAG,
			at: (deps.now ?? new Date()).getTime()
		});
		if (r === 'sent') sent++;
	}
	return sent
		? {
				ok: true,
				message: `Sent to ${sent} of your ${results.length === 1 ? 'device' : 'devices'}.`
			}
		: {
				ok: false,
				message: 'The push service did not accept it. Switch off and on again in Settings.'
			};
}

/**
 * "Send me one of each": every kind that may be pushed, in its real words over made-up items, to
 * the signed-in admin's own devices and nobody else's. Each has its own tag so they sit side by
 * side. Reads no rota, claims nothing and is not counted in the caps or the Reach numbers.
 */
export async function sendSamples(
	deps: PushDeps,
	person: string
): Promise<{ ok: boolean; message: string }> {
	const status = await pushStatus(deps.db, deps.env, person);
	const vapid = vapidFrom(deps.env);
	if (!vapid || !status.on)
		return { ok: false, message: 'Switch on "Test on my devices" or "On for everyone" first.' };
	const { results } = await deps.db
		.prepare(
			`SELECT id, person, user_id, endpoint, p256dh, auth FROM push_subscriptions WHERE person = ?`
		)
		.bind(person)
		.all<SubRow>();
	if (!results.length)
		return {
			ok: false,
			message: 'None of your devices has notifications on. Switch them on in Settings first.'
		};
	const at = (deps.now ?? new Date()).getTime();
	const samples = sampleMessages();
	let reached = 0;
	for (const sub of results) {
		let sent = 0;
		for (const { kind, message } of samples) {
			const r = await deliver(deps, vapid, sub, { ...message, tag: `test-${kind}`, at });
			if (r === 'sent') sent++;
		}
		if (sent === samples.length) reached++;
	}
	return {
		ok: reached > 0,
		message: `Sent ${samples.length} test notifications. ${reached} of ${results.length} ${
			results.length === 1 ? 'device' : 'devices'
		} took all of them.`
	};
}

// ---------- opened, installed, counts ----------

export async function markOpened(
	db: D1Database,
	person: string,
	id: string,
	now = new Date()
): Promise<void> {
	await db
		.prepare(`UPDATE push_sends SET opened_at = COALESCE(opened_at, ?) WHERE id = ? AND person = ?`)
		.bind(now.toISOString(), id, person)
		.run();
}

export const PLATFORMS = ['ios', 'android', 'other'] as const;

/** The hub was opened from a home screen on one of this person's devices. */
export async function recordInstall(
	db: D1Database,
	person: string,
	platform: string,
	now = new Date()
): Promise<void> {
	if (!person) return;
	const at = now.toISOString();
	const p = (PLATFORMS as readonly string[]).includes(platform) ? platform : 'other';
	await db
		.prepare(
			`INSERT INTO app_installs (person, platform, first_seen, last_seen) VALUES (?, ?, ?, ?)
			 ON CONFLICT (person) DO UPDATE SET platform = excluded.platform, last_seen = excluded.last_seen`
		)
		.bind(person, p, at, at)
		.run();
}

export interface Reach {
	installed: number;
	pushOn: number;
	sent: number;
	opened: number;
}

/** Counts only, never who. "This week" is the last seven days. */
export async function reach(db: D1Database, now = new Date()): Promise<Reach> {
	const week = new Date(now.getTime() - 7 * 86_400_000).toISOString();
	const quarter = new Date(now.getTime() - 90 * 86_400_000).toISOString();
	const r = await db
		.prepare(
			`SELECT
				(SELECT COUNT(*) FROM app_installs WHERE last_seen >= ?) AS installed,
				(SELECT COUNT(DISTINCT person) FROM push_subscriptions) AS pushOn,
				(SELECT COUNT(*) FROM push_sends WHERE sent_at >= ?) AS sent,
				(SELECT COUNT(*) FROM push_sends WHERE sent_at >= ? AND opened_at IS NOT NULL) AS opened`
		)
		.bind(quarter, week, week)
		.first<Reach>();
	return r ?? { installed: 0, pushOn: 0, sent: 0, opened: 0 };
}
