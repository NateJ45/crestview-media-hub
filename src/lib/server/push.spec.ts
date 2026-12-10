// sendPush over the real migrations (node:sqlite) and the fixture rota (placeholder names),
// with a fixed clock and a stand-in push service: the switch, quiet hours, the daily cap,
// nothing twice, nothing read, one notification for several things, dead devices removed,
// access re-checked, test mode and the Reach counts. No real endpoint or key.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { markRead } from './for-you';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { saveHubSettings } from './hub-settings';
import {
	ensureBandServices,
	listBandServices,
	setBandMember,
	setBandSkill,
	setBandSlot
} from './band-rota';
import { setBandDecline } from './band-member';
import { askForChild, confirmLink, endLink, listLinked } from './guardians';
import { DAILY_CAP } from '#lib/push-rules.js';
import { b64url } from './push-crypto';
import { SELF_LIMITS } from './self-limits';
import {
	devicesFor,
	GONE_LIMIT,
	markOpened,
	pushStatus,
	reach,
	recordInstall,
	removeForSession,
	removeOtherSessions,
	sendPush,
	sendSamples,
	sendTest,
	setPushMode,
	subscribe,
	unsubscribe,
	type PushDeps,
	type PushEnv,
	type Who
} from './push';

/** Wednesday 11:00 in New York. */
const DAY = new Date('2026-11-18T16:00:00Z');
/** Wednesday 23:00 in New York. */
const NIGHT = new Date('2026-11-19T04:00:00Z');

let db: ReturnType<typeof memoryD1>;
let env: PushEnv;
let keys: { p256dh: string; auth: string };
let sent: { url: string; headers: Record<string, string> }[];
let answer: number;

async function throwaway() {
	const sign = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
		'sign',
		'verify'
	])) as CryptoKeyPair;
	const dh = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
		'deriveBits'
	])) as CryptoKeyPair;
	return {
		publicKey: b64url(await crypto.subtle.exportKey('raw', sign.publicKey)),
		privateKey: (await crypto.subtle.exportKey('jwk', sign.privateKey)).d!,
		sub: {
			p256dh: b64url(await crypto.subtle.exportKey('raw', dh.publicKey)),
			auth: b64url(crypto.getRandomValues(new Uint8Array(16)))
		}
	};
}

const fetcher: typeof fetch = async (url, init) => {
	sent.push({ url: String(url), headers: init!.headers as Record<string, string> });
	return new Response(null, { status: answer });
};
const deps = (now = DAY): PushDeps => ({ db, env, now, fetcher });
const endpoint = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;

function user(id: string, email: string) {
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES (?, ?, ?, 1, '2026-11-01', '2026-11-01')`
		)
		.run(id, id, email);
}

const emailOf = (rota: string) =>
	(fixture as unknown as { people: { rota: string; email: string }[] }).people.find(
		(p) => p.rota === rota
	)!.email;

const who = (person: string, userId: string, sessionId = `s-${userId}`): Who => ({
	person,
	userId,
	sessionId,
	userAgent: 'Mozilla/5.0 (iPhone) Safari/605'
});
const jordan = () => who('Jordan', 'u-jordan');
const join = (w: Who, name: string, now = DAY) =>
	subscribe(deps(now), w, { endpoint: endpoint(name), keys });

/** A db whose read of the day's send count answers now but hands it back only once `gate` opens. */
function holdCount(base: D1Database, gate: Promise<void>): D1Database {
	const wrap = (st: D1PreparedStatement): D1PreparedStatement =>
		({
			bind: (...v: unknown[]) => wrap(st.bind(...v)),
			first: async <T>() => {
				const r = await st.first<T>();
				await gate;
				return r;
			},
			run: () => st.run(),
			all: () => st.all()
		}) as unknown as D1PreparedStatement;
	return new Proxy(base, {
		get(t, k) {
			if (k === 'prepare')
				return (sql: string) => {
					const st = t.prepare(sql);
					return /^SELECT COUNT\(\*\) AS n FROM push_sends/.test(sql) ? wrap(st) : st;
				};
			const v = Reflect.get(t, k);
			return typeof v === 'function' ? v.bind(t) : v;
		}
	});
}

let n = 0;
async function ask(asked: string, slot = 'tradCamera') {
	const id = `ask-${++n}`;
	await db
		.prepare(
			`INSERT INTO slot_requests (id, service_id, slot, asked, asked_by, asked_at, expires_at)
			 VALUES (?, ?, ?, ?, 'Sam', ?, '2099-01-01T00:00:00.000Z')`
		)
		.bind(id, '2026-11-29', slot, asked, new Date(DAY.getTime() + n * 1000).toISOString())
		.run();
	return `ask:${id}`;
}
// Emptied before each test: one open ask per slot.
const SLOTS = ['tradCamera', 'tradSound', 'tradPro', 'tradStream', 'contSound', 'contPro'];

beforeEach(async () => {
	db = memoryD1();
	const snap = structuredClone(fixture) as unknown as Snapshot;
	for (const s of snap.services)
		if (s.date === '2026-11-29') for (const k of SLOTS) (s.slots as Record<string, string>)[k] = '';
	await seedRota(db, snap);
	const k = await throwaway();
	keys = k.sub;
	env = {
		VAPID_PUBLIC_KEY: k.publicKey,
		VAPID_PRIVATE_KEY: k.privateKey,
		PUBLIC_ORIGIN: 'https://hub.example'
	};
	sent = [];
	answer = 201;
	user('u-jordan', emailOf('Jordan'));
	user('u-pat', emailOf('Pat'));
	await setPushMode(db, 'on', '', 'Sam');
});

describe('switched off by default', () => {
	it('does nothing without the keys or the switch, and nothing subscribes', async () => {
		db.raw.exec('DELETE FROM push_settings');
		let status = await pushStatus(db, env, 'Jordan');
		expect(status).toMatchObject({ keys: true, mode: 'off', on: false, publicKey: null });
		expect(await join(jordan(), 'a')).toEqual({ ok: false, reason: 'off' });
		await setPushMode(db, 'on', '', 'Sam');
		env = { PUBLIC_ORIGIN: 'https://hub.example' };
		status = await pushStatus(db, env, 'Jordan');
		expect(status).toMatchObject({ keys: false, on: false, publicKey: null });
		expect(await join(jordan(), 'a')).toEqual({ ok: false, reason: 'off' });
		await ask('Jordan');
		expect(await sendPush(deps())).toEqual({ people: 0 });
		expect(sent).toHaveLength(0);
		expect(await devicesFor(db, 'Jordan')).toEqual([]);
	});

	it('in test mode reaches only the test person’s own devices', async () => {
		await join(jordan(), 'a');
		await join(who('Pat', 'u-pat'), 'b');
		await setPushMode(db, 'test', 'Jordan', 'Jordan');
		await ask('Jordan');
		await ask('Pat', 'tradSound');
		expect(await sendPush(deps())).toEqual({ people: 1 });
		expect(sent.map((s) => s.url)).toEqual([endpoint('a')]);
		expect((await pushStatus(db, env, 'Pat')).on).toBe(false);
		sent = [];
		expect((await sendTest(deps(NIGHT), 'Jordan')).ok).toBe(true);
		expect(sent.map((s) => s.url)).toEqual([endpoint('a')]);
		expect((await sendTest(deps(), 'Pat')).ok).toBe(false);
	});

	it('sends one of each kind to your own devices only', async () => {
		await join(jordan(), 'a');
		await join(who('Pat', 'u-pat'), 'b');
		sent = [];
		expect((await sendSamples(deps(NIGHT), 'Jordan')).ok).toBe(true);
		expect(new Set(sent.map((s) => s.url))).toEqual(new Set([endpoint('a')]));
		// Each sits beside the others: its own topic at the push service.
		expect(new Set(sent.map((s) => s.headers.topic)).size).toBe(sent.length);
		expect((await reach(db, DAY)).sent).toBe(0);
	});
});

describe('sending', () => {
	it('sends a new ask once, and not what was waiting before the device joined', async () => {
		await ask('Jordan');
		await join(jordan(), 'a');
		await sendPush(deps());
		expect(sent).toHaveLength(0);
		await ask('Jordan', 'tradSound');
		expect(await sendPush(deps())).toEqual({ people: 1 });
		await sendPush(deps());
		expect(sent).toHaveLength(1);
		expect(sent[0].headers.topic).toBe('hub');
		expect(sent[0].headers.authorization).toMatch(/^vapid t=.+, k=.+/);
	});

	it('counts what an earlier notification carried, not what was waiting before', async () => {
		await ask('Jordan');
		await join(jordan(), 'a');
		const titles: string[] = [];
		const count = async () => {
			await sendPush(deps());
			titles.push(
				String(db.raw.prepare('SELECT COUNT(*) AS n FROM push_items WHERE sent = 1').get()!.n)
			);
		};
		await ask('Jordan', 'tradSound');
		await count();
		await ask('Jordan', 'tradPro');
		await count();
		expect(titles).toEqual(['1', '2']);
	});

	it('holds everything in quiet hours and sends it the next morning', async () => {
		await join(jordan(), 'a');
		await ask('Jordan');
		expect(await sendPush(deps(NIGHT))).toEqual({ people: 0 });
		expect(sent).toHaveLength(0);
		expect(await sendPush(deps(new Date('2026-11-19T13:05:00Z')))).toEqual({ people: 1 });
	});

	it('puts several changes in one notification', async () => {
		await join(jordan(), 'a');
		await ask('Jordan');
		await ask('Jordan', 'tradSound');
		await ask('Jordan', 'tradPro');
		await sendPush(deps());
		expect(sent).toHaveLength(1);
	});

	it('stops at the daily cap and starts again the next day', async () => {
		await join(jordan(), 'a');
		for (const slot of SLOTS.slice(0, 5)) {
			await ask('Jordan', slot);
			await sendPush(deps());
		}
		expect(sent).toHaveLength(4);
		await sendPush(deps(new Date('2026-11-19T16:00:00Z')));
		expect(sent).toHaveLength(5);
	});

	it('keeps the daily cap when two runs overlap', async () => {
		await join(jordan(), 'a');
		for (const slot of SLOTS.slice(0, DAILY_CAP - 1)) {
			await ask('Jordan', slot);
			await sendPush(deps());
		}
		expect(sent).toHaveLength(DAILY_CAP - 1);
		// The second run reads the day's count, then waits while the first run sends.
		let open!: () => void;
		const gate = new Promise<void>((r) => (open = r));
		const slow = sendPush({ ...deps(), db: holdCount(db, gate) });
		await ask('Jordan', SLOTS[DAILY_CAP - 1]);
		await sendPush(deps());
		await ask('Jordan', SLOTS[DAILY_CAP]);
		open();
		await slow;
		expect(sent.length).toBeLessThanOrEqual(DAILY_CAP);
		const n = db.raw.prepare('SELECT COUNT(*) AS n FROM push_sends').get() as { n: number };
		expect(n.n).toBeLessThanOrEqual(DAILY_CAP);
	});

	it('does not push what was already read in the hub', async () => {
		await join(jordan(), 'a');
		const key = await ask('Jordan');
		await markRead(db, 'Jordan', [key]);
		await sendPush(deps());
		expect(sent).toHaveLength(0);
	});

	it('respects "Push to this phone" for the group', async () => {
		await join(jordan(), 'a');
		await db
			.prepare(
				`INSERT INTO notification_prefs (person, grp, hub, email, push, updated_at)
				 VALUES ('Jordan', 'requests', 1, 0, 0, 'x')`
			)
			.run();
		await ask('Jordan');
		await sendPush(deps());
		expect(sent).toHaveLength(0);
	});

	it('only looks at the people it is asked about', async () => {
		await join(jordan(), 'a');
		await join(who('Pat', 'u-pat'), 'b');
		await ask('Jordan');
		await ask('Pat', 'tradSound');
		await sendPush(deps(), { people: ['Pat'] });
		expect(sent.map((s) => s.url)).toEqual([endpoint('b')]);
	});

	it('removes a device the push service says is gone, only after it says so again', async () => {
		await join(jordan(), 'a');
		answer = 410;
		for (let i = 0; i < GONE_LIMIT; i++) {
			expect(await devicesFor(db, 'Jordan')).toHaveLength(1);
			await ask('Jordan', SLOTS[i]);
			await sendPush(deps());
		}
		expect(await devicesFor(db, 'Jordan')).toHaveLength(0);
		expect((await reach(db, DAY)).sent).toBe(0);
	});

	it('tries again after the push service was busy, and never throws', async () => {
		await join(jordan(), 'a');
		await ask('Jordan');
		answer = 503;
		expect(await sendPush(deps())).toEqual({ people: 0 });
		answer = 201;
		expect(await sendPush(deps())).toEqual({ people: 1 });
		await ask('Jordan', 'tradSound');
		const broken: PushDeps = {
			...deps(),
			fetcher: () => Promise.reject(new Error('no network'))
		};
		await expect(sendPush(broken)).resolves.toEqual({ people: 0 });
		await expect(sendPush({ ...deps(), db: {} as D1Database })).resolves.toEqual({ people: 0 });
	});

	it('checks access again before sending: a device for no one is removed', async () => {
		await join(jordan(), 'a');
		db.raw.prepare(`UPDATE "user" SET email = 'gone@example.org' WHERE id = 'u-jordan'`).run();
		await ask('Jordan');
		await sendPush(deps());
		expect(sent).toHaveLength(0);
		expect(await devicesFor(db, 'Jordan')).toHaveLength(0);
	});
});

describe('devices belong to the signed-in person', () => {
	it('refuses a bad endpoint or bad keys', async () => {
		for (const input of [
			{ endpoint: 'https://example.com/x', keys },
			{ endpoint: endpoint('a'), keys: { p256dh: 'x', auth: 'y' } },
			{ endpoint: endpoint('a') }
		])
			expect(await subscribe(deps(), jordan(), input)).toEqual({ ok: false, reason: 'invalid' });
	});

	it('refuses a key that is not a point on the curve', async () => {
		const bad = new Uint8Array(65);
		bad[0] = 4;
		bad.fill(7, 1);
		expect(
			await subscribe(deps(), jordan(), {
				endpoint: endpoint('a'),
				keys: { p256dh: b64url(bad), auth: keys.auth }
			})
		).toEqual({ ok: false, reason: 'invalid' });
	});

	it('stops taking new devices after the daily cap', async () => {
		for (let i = 0; i < SELF_LIMITS.push; i++)
			expect((await join(jordan(), `d${i}`)).ok).toBe(true);
		expect(await join(jordan(), 'one-more')).toEqual({ ok: false, reason: 'limit' });
		expect(await devicesFor(db, 'Jordan')).toHaveLength(SELF_LIMITS.push);
	});

	it('moves a shared browser to whoever signed in last, and only its owner can switch it off', async () => {
		const r = await join(jordan(), 'a');
		if (!r.ok) throw new Error('not stored');
		await unsubscribe(db, 'Pat', r.id);
		expect(await devicesFor(db, 'Jordan')).toHaveLength(1);
		await join(who('Pat', 'u-pat'), 'a');
		expect(await devicesFor(db, 'Jordan')).toHaveLength(0);
		expect(await devicesFor(db, 'Pat')).toHaveLength(1);
		await unsubscribe(db, 'Pat', r.id);
		expect(await devicesFor(db, 'Pat')).toHaveLength(0);
	});

	it('signing out takes the device with it', async () => {
		await join(who('Jordan', 'u-jordan', 's1'), 'a');
		await join(who('Jordan', 'u-jordan', 's2'), 'b');
		await removeOtherSessions(db, 'u-jordan', 's2');
		expect(await devicesFor(db, 'Jordan')).toHaveLength(1);
		await removeForSession(db, 's2');
		expect(await devicesFor(db, 'Jordan')).toHaveLength(0);
	});
});

describe('reach', () => {
	it('is counts only', async () => {
		await join(jordan(), 'a');
		await join(jordan(), 'b');
		await recordInstall(db, 'Jordan', 'ios', DAY);
		await recordInstall(db, 'Jordan', 'nonsense', DAY);
		await ask('Jordan');
		await sendPush(deps());
		const id = db.raw.prepare(`SELECT id FROM push_sends`).get() as { id: string };
		await markOpened(db, 'Pat', id.id, DAY);
		expect((await reach(db, DAY)).opened).toBe(0);
		await markOpened(db, 'Jordan', id.id, DAY);
		expect(await reach(db, DAY)).toEqual({ installed: 1, pushOn: 1, sent: 1, opened: 1 });
	});
});

describe("a guardian's device and a linked child", () => {
	async function link(guardian: string, child: string) {
		const a = await askForChild(db, guardian, { first: child, last: 'Lee' });
		if (!a.ok) throw new Error('ask');
		await confirmLink(db, a.id, child, 'Sam');
	}

	it("carries the child's ask once, and the child's own devices carry nothing", async () => {
		await link('Jordan', 'Pat');
		await join(jordan(), 'a');
		await ask('Pat');
		expect(await sendPush(deps())).toEqual({ people: 1 });
		expect(sent.map((s) => s.url)).toEqual([endpoint('a')]);
		await sendPush(deps());
		expect(sent).toHaveLength(1);
	});

	it('does nothing for a child who is not linked, or after the link ends', async () => {
		await join(jordan(), 'a');
		await ask('Pat');
		await sendPush(deps());
		expect(sent).toHaveLength(0);
		await link('Jordan', 'Pat');
		const [l] = await listLinked(db);
		await endLink(db, l.id, 'Sam');
		await ask('Pat', 'tradSound');
		await sendPush(deps());
		expect(sent).toHaveLength(0);
	});

	it("keeps the guardian's quiet hours", async () => {
		await link('Jordan', 'Pat');
		await join(jordan(), 'a');
		await ask('Pat');
		expect(await sendPush(deps(NIGHT))).toEqual({ people: 0 });
		expect(sent).toHaveLength(0);
		expect(await sendPush(deps(new Date('2026-11-19T13:05:00Z')))).toEqual({ people: 1 });
	});

	it("shares the guardian's daily cap with the child's pushes", async () => {
		await link('Jordan', 'Pat');
		await join(jordan(), 'a');
		for (const slot of SLOTS.slice(0, DAILY_CAP)) {
			await ask(slot === SLOTS[0] ? 'Jordan' : 'Pat', slot);
			await sendPush(deps());
		}
		expect(sent).toHaveLength(DAILY_CAP);
		await ask('Pat', SLOTS[DAILY_CAP]);
		await sendPush(deps());
		expect(sent).toHaveLength(DAILY_CAP);
	});
});

describe('worship people off the Roster', () => {
	it('a worship lead keyed guest:<id> gets one push when a band seat needs cover', async () => {
		user('u-morgan', 'morgan.lead@example.org');
		db.raw
			.prepare(
				`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name)
				 VALUES ('morgan.lead@example.org', 'email', 'worship', 'lead', 'grant', 'Sam', '2026-11-01', 'Morgan Example')`
			)
			.run();
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Sam');
		await setBandMember(db, { rota: 'Jordan', on: true, expected: false, by: 'Sam' });
		await setBandSkill(db, {
			rota: 'Jordan',
			positionId: 'keys',
			level: 'plays',
			expected: null,
			by: 'Sam'
		});
		await ensureBandServices(db, '2026-11-18', '2026-12-31', 'Sam');
		const [svc] = (await listBandServices(db, '2026-11-18', '2026-12-31')).filter(
			(v) => v.kind === 'cont' && v.needed
		);
		const seat = svc.seats.find((q) => q.positionId === 'keys')!;
		await setBandSlot(db, {
			serviceKey: svc.key,
			positionId: 'keys',
			seat: seat.seat,
			person: 'Jordan',
			expected: '',
			by: 'Sam'
		});
		// A device joined first: what already waits is never sent to it, only what comes after.
		const lead = who('guest:u-morgan', 'u-morgan');
		expect(await join(lead, 'g')).toMatchObject({ ok: true });
		await setBandDecline(db, { rota: 'Jordan', serviceKey: svc.key, on: true });
		expect(await sendPush(deps())).toEqual({ people: 1 });
		expect(sent).toHaveLength(1);
		// Nothing twice, and Jordan (a band member, not a leader) is not told about it.
		expect(await sendPush(deps())).toEqual({ people: 0 });
		expect(sent).toHaveLength(1);
	});
});
