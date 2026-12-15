// Sending the order of service (docs/SERVICE-PAGE-PLAN.md section 4 "The send", slice 9) over the
// real migrations (node:sqlite), with a FAKE mail service: every "email" here is a call to a fake
// fetch that records what would have gone. Nothing leaves the machine. Placeholder people only.
//
// The safety rules under test: nothing is sent on save or share; nothing without worship.manage;
// the review's list is exactly who gets it; test mode sends every one to the test address only; a
// double press sends once; someone switched off or left out gets nothing; no sender means no send.
// And from the 2026-12-15 review: off until switched on (MAIL_ORDER exactly "on" AND the leaders'
// switch); a test press never reaches real addresses; a press the pull may not deliver is stopped,
// never woken later; a child's copy shows as going to a guardian, by the delivery's own function;
// a batch over BATCH carries into the next pull without loss or a duplicate.
import { describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { getServiceOrder, startServiceOrder } from './service-orders';
import { applyOrderAction } from './service-page/order-actions';
import { applySendAction, type SendEnv } from './service-page/order-send-actions';
import { runOrderMail } from './order-mail';
import { signOrderToken, verifyOrderToken } from './order-link';
import { BATCH, getOrderSend, recordOrderSend, setOrderPerson } from './order-sends';
import { saveControl } from './email-controls';
import { settingOf } from '#lib/email-controls.js';
import { servicesInRange } from './db';
import { orderEditor } from './service-page/order-editor';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-25';
const NOW = new Date('2026-11-25T15:00:00Z');
const LEAD: AnyRole[] = ['worship:lead'];
const SECRET = 'a-test-link-secret-that-is-long-enough';

type Db = ReturnType<typeof memoryD1>;

const ENV: SendEnv & { LINK_SECRET: string } = {
	MAIL_API_KEY: 'test-key',
	MAIL_FROM: 'Hub <hub@example.org>',
	PUBLIC_ORIGIN: 'https://hub.example',
	LINK_SECRET: SECRET,
	ADMIN_EMAILS: 'jordan@example.com robin@example.com',
	MAIL_ORDER: 'on'
};
const NO_SENDER: SendEnv = { PUBLIC_ORIGIN: 'https://hub.example', ADMIN_EMAILS: ENV.ADMIN_EMAILS };
const TEST_MODE: SendEnv = { ...ENV, MAIL_TEST_TO: 'tester@example.org' };

const ITEMS = [
	{
		id: 'o000000000001',
		section: 'Gathering',
		title: 'Welcome',
		kind: 'word',
		who: 'Pat',
		length: 120,
		notes: { av: 'Mic on the lectern' },
		cues: { sound: 'CUE-NOT-FOR-EMAIL' },
		songId: null,
		songKey: '',
		setlistId: null
	},
	{
		id: 'o000000000002',
		section: 'Gathering',
		title: 'Song one',
		kind: 'song',
		who: 'Jordan',
		length: 240,
		notes: {},
		cues: {},
		songId: null,
		songKey: 'G',
		setlistId: null
	}
];

/** A fake mail service: records each would-be email, sends nothing anywhere. */
function fakeMail() {
	const sent: { to: string; subject: string; html: string; text: string }[] = [];
	const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
		const b = JSON.parse(String(init?.body)) as {
			to: string[];
			subject: string;
			html: string;
			text: string;
		};
		sent.push({ to: b.to[0], subject: b.subject, html: b.html, text: b.text });
		return new Response('{"id":"fake"}', { status: 200 });
	});
	return { sent, deps: { fetch: fetch as unknown as typeof globalThis.fetch }, fetch };
}

/** The leaders' switch for the order email (Emails), on or off. */
const leadersSwitch = (db: Db, on: boolean) =>
	saveControl(db, 'order', { enabled: on, day: 0, hour: 9 }, NOW);

async function ready(opts: { switchOn?: boolean } = {}): Promise<Db> {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	if (opts.switchOn ?? true) await leadersSwitch(db, true);
	// Pat and Robin are pastors; Robin is also on Traditional and an admin (a band leader): three groups.
	for (const who of ['Pat', 'Robin'])
		await db
			.prepare(
				`INSERT INTO role_grants (subject, kind, role, granted_by, granted_at) VALUES (?, 'rota', 'pastor', 'test', ?)`
			)
			.bind(who.toLowerCase(), NOW.toISOString())
			.run();
	const r = await startServiceOrder(db, {
		serviceId: SUNDAY,
		service: 'Traditional',
		items: ITEMS,
		source: 'usual',
		by: 'Lee'
	});
	expect(r.ok).toBe(true);
	return db;
}

const base = { date: SUNDAY, serviceId: SUNDAY, service: 'Traditional' };

async function review(db: Db, env: SendEnv = ENV, roles: AnyRole[] = LEAD) {
	const out = await applySendAction(
		db,
		env,
		roles,
		'Lee',
		{ kind: 'review', ...base, note: '' },
		{ today: TODAY, now: NOW }
	);
	if (!out.ok || !out.review) throw new Error('no review');
	return out.review;
}

async function press(
	db: Db,
	people: string[],
	opts: { env?: SendEnv; roles?: AnyRole[]; version?: number; count?: number; now?: Date } = {}
) {
	const version = opts.version ?? (await getServiceOrder(db, SUNDAY, 'Traditional'))!.version;
	return applySendAction(
		db,
		opts.env ?? ENV,
		opts.roles ?? LEAD,
		'Lee',
		{
			kind: 'send',
			...base,
			version,
			people,
			count: opts.count ?? people.length,
			note: 'See you Sunday'
		},
		{ today: TODAY, now: opts.now ?? NOW }
	);
}

const reachableKeys = async (db: Db, env: SendEnv = ENV) =>
	(await review(db, env)).people.filter((p) => p.reachable).map((p) => p.key);

const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

const sendRows = async (db: Db) =>
	(await db.prepare(`SELECT COUNT(*) AS n FROM service_order_sends`).first<{ n: number }>())!.n;

describe('the order send', () => {
	it('sends nothing on save or share', async () => {
		const db = await ready();
		const v = (await getServiceOrder(db, SUNDAY, 'Traditional'))!.version;
		const saved = await applyOrderAction(
			db,
			LEAD,
			'Lee',
			{ kind: 'save', ...base, items: ITEMS, version: v },
			{ today: TODAY, now: NOW }
		);
		expect(saved.ok).toBe(true);
		const shared = await applyOrderAction(
			db,
			LEAD,
			'Lee',
			{ kind: 'share', ...base, version: v + 1 },
			{ today: TODAY, now: NOW }
		);
		expect(shared.ok).toBe(true);
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, NOW, mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
		expect(await sendRows(db)).toBe(0);
	});

	it('refuses everything without worship.manage, and stores nothing', async () => {
		const db = await ready();
		for (const roles of [['volunteer'], ['worship:member'], ['pastor']] as AnyRole[][]) {
			const out = await applySendAction(
				db,
				ENV,
				roles,
				'Sam',
				{ kind: 'review', ...base, note: '' },
				{ today: TODAY, now: NOW }
			);
			expect(out).toMatchObject({ ok: false, status: 404 });
			expect(await press(db, ['Robin'], { roles })).toMatchObject({ ok: false, status: 404 });
		}
		expect(await sendRows(db)).toBe(0);
	});

	it('emails exactly the people the review listed, each once, after the pull', async () => {
		const db = await ready();
		const r = await review(db);
		const keys = r.people.filter((p) => p.reachable).map((p) => p.key);
		// Robin is on the service, a pastor and a leader: listed once, in the first group.
		expect(r.people.filter((p) => p.key === 'Robin')).toEqual([
			expect.objectContaining({ group: 'service' })
		]);
		expect(keys).toEqual(expect.arrayContaining(['Robin', 'Morgan', 'Riley', 'Taylor', 'Pat']));
		expect(r.on).toBe(true);
		expect(r.test).toBe(false);
		expect(r.preview.html).toContain('Song one');
		// The review never carries an address.
		expect(JSON.stringify(r)).not.toMatch(/@example\.com/);

		const out = await press(db, keys);
		expect(out).toMatchObject({ ok: true, recipients: keys.length });
		// Pressed, not sent: nothing went yet.
		const mail = fakeMail();
		expect(mail.fetch).not.toHaveBeenCalled();
		const row = await getOrderSend(db, (out as { sendId: string }).sendId);
		expect(row!.people).toEqual(keys);
		expect(row!.recipients).toBe(keys.length);
		// Sending also shared it.
		expect((await getServiceOrder(db, SUNDAY, 'Traditional'))!.sharedAt).not.toBeNull();

		expect(await runOrderMail(db, ENV, NOW, mail.deps)).toBe(keys.length);
		const to = mail.sent.map((m) => m.to);
		expect(new Set(to).size).toBe(to.length);
		expect(to).toHaveLength(keys.length);
		expect(to).toContain('robin@example.com');
		// Only what was typed: never the booth cues.
		for (const m of mail.sent) {
			expect(m.html).not.toContain('CUE-NOT-FOR-EMAIL');
			expect(m.text).not.toContain('CUE-NOT-FOR-EMAIL');
			expect(m.text).toContain('Song one (G)');
			expect(m.text).toContain('AV: Mic on the lectern');
			expect(m.html).toContain('/go/order/');
		}
		expect((await getOrderSend(db, row!.id))!.doneAt).not.toBeNull();
		// A second pull sends nobody again.
		expect(await runOrderMail(db, ENV, NOW, mail.deps)).toBe(0);
	});

	it('in test mode sends every email to the test address only', async () => {
		const db = await ready();
		const r = await review(db, TEST_MODE);
		expect(r.test).toBe(true);
		const keys = r.people.filter((p) => p.reachable).map((p) => p.key);
		expect(await press(db, keys, { env: TEST_MODE })).toMatchObject({ ok: true });
		const mail = fakeMail();
		await runOrderMail(db, TEST_MODE, NOW, mail.deps);
		expect(mail.sent.length).toBe(keys.length);
		for (const m of mail.sent) {
			expect(m.to).toBe('tester@example.org');
			expect(m.subject).toMatch(/TEST/);
		}
	});

	it('sends once for a double press', async () => {
		const db = await ready();
		const keys = (await review(db)).people.filter((p) => p.reachable).map((p) => p.key);
		const v = (await getServiceOrder(db, SUNDAY, 'Traditional'))!.version;
		const [a, b] = await Promise.all([
			press(db, keys, { version: v }),
			press(db, keys, { version: v })
		]);
		expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
		// And again after it went: nothing changed, so no send.
		expect((await press(db, keys)).ok).toBe(false);
		expect(await sendRows(db)).toBe(1);
		const mail = fakeMail();
		await runOrderMail(db, ENV, NOW, mail.deps);
		expect(mail.sent).toHaveLength(keys.length);
	});

	it('gives nothing to someone switched off, or left out after the press', async () => {
		const db = await ready();
		const keys = (await review(db)).people.filter((p) => p.reachable).map((p) => p.key);
		const without = keys.filter((k) => k !== 'Morgan');
		expect(await press(db, without)).toMatchObject({ ok: true, recipients: without.length });
		// "Never include" added before the pull still wins.
		await setOrderPerson(db, { person: 'Riley', mode: 'never', by: 'Lee' });
		const mail = fakeMail();
		await runOrderMail(db, ENV, NOW, mail.deps);
		const to = mail.sent.map((m) => m.to);
		expect(to).not.toContain('morgan@example.com');
		expect(to).not.toContain('riley@example.com');
		// And Riley is off the next review's list.
		expect((await review(db)).people.map((p) => p.key)).not.toContain('Riley');
	});

	it('refuses a list that is not the one reviewed', async () => {
		const db = await ready();
		const keys = (await review(db)).people.filter((p) => p.reachable).map((p) => p.key);
		// Someone not on the list cannot be added by the form, and the count must match.
		expect(await press(db, [...keys, 'Sam'], { count: keys.length + 1 })).toMatchObject({
			ok: false,
			status: 409
		});
		expect(await sendRows(db)).toBe(0);
	});

	it('with no sender says so and stores nothing', async () => {
		const db = await ready();
		const r = await review(db, NO_SENDER);
		expect(r.on).toBe(false);
		const keys = r.people.filter((p) => p.reachable).map((p) => p.key);
		const out = await press(db, keys, { env: NO_SENDER });
		expect(out).toMatchObject({ ok: false, status: 409 });
		expect((out as { message: string }).message).toMatch(/not set up/);
		expect(await sendRows(db)).toBe(0);
		const mail = fakeMail();
		expect(await runOrderMail(db, NO_SENDER, NOW, mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
	});

	it('cancels before the pull, and then nobody gets it', async () => {
		const db = await ready();
		const keys = (await review(db)).people.filter((p) => p.reachable).map((p) => p.key);
		const out = (await press(db, keys)) as { ok: true; sendId: string };
		const c = await applySendAction(
			db,
			ENV,
			LEAD,
			'Lee',
			{ kind: 'cancel', ...base, id: out.sendId },
			{ today: TODAY, now: NOW }
		);
		expect(c.ok).toBe(true);
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, NOW, mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
	});

	it('is off on a hub that has never seen it: MAIL_ORDER must be "on" and the leaders must switch it on', async () => {
		// No stored row reads as off for this one email.
		expect(settingOf('order', undefined).enabled).toBe(false);
		expect(settingOf('order', { enabled: 1, day: null, hour: null }).enabled).toBe(true);
		const unset: SendEnv = { ...ENV, MAIL_ORDER: undefined };
		for (const [env, switchOn] of [
			[unset, false],
			[unset, true],
			[{ ...ENV, MAIL_ORDER: 'yes' }, true],
			[{ ...ENV, MAIL_ORDER: 'off' }, true],
			[ENV, false]
		] as [SendEnv, boolean][]) {
			const db = await ready({ switchOn });
			const r = await review(db, env);
			expect(r.on).toBe(false);
			expect(r.off).toBe('switch');
			const out = await press(
				db,
				r.people.filter((p) => p.reachable).map((p) => p.key),
				{ env }
			);
			expect(out).toMatchObject({ ok: false, status: 409 });
			expect((out as { message: string }).message).toMatch(/not switched on/);
			// Nothing stored, so nothing can go later when it is switched on.
			expect(await sendRows(db)).toBe(0);
			const mail = fakeMail();
			expect(await runOrderMail(db, ENV, NOW, mail.deps)).toBe(0);
			expect(mail.fetch).not.toHaveBeenCalled();
		}
		// Both on: on.
		const db = await ready();
		expect((await review(db)).on).toBe(true);
	});

	it('never delivers a test press to real addresses once test mode is gone', async () => {
		const db = await ready();
		const keys = await reachableKeys(db, TEST_MODE);
		const out = (await press(db, keys, { env: TEST_MODE })) as { ok: true; sendId: string };
		expect(out.ok).toBe(true);
		expect((await getOrderSend(db, out.sendId))!.test).toBe(true);
		// Test mode switched off before the pull: stopped with a reason, nobody emailed.
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, NOW, mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
		const row = await getOrderSend(db, out.sendId);
		expect(row!.stopReason).toBe('test-off');
		expect(row!.stoppedAt).not.toBeNull();
		// And never later, test mode back on or not.
		expect(await runOrderMail(db, TEST_MODE, later(5), mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
	});

	it('sends a real press only to the test address while test mode is on', async () => {
		const db = await ready();
		const keys = await reachableKeys(db);
		expect(await press(db, keys)).toMatchObject({ ok: true });
		const mail = fakeMail();
		expect(await runOrderMail(db, TEST_MODE, NOW, mail.deps)).toBe(keys.length);
		expect(new Set(mail.sent.map((m) => m.to))).toEqual(new Set(['tester@example.org']));
	});

	it('stops a press not picked up within 30 minutes, and never sends it later', async () => {
		const db = await ready();
		const out = (await press(db, await reachableKeys(db))) as { ok: true; sendId: string };
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, later(31), mail.deps)).toBe(0);
		expect((await getOrderSend(db, out.sendId))!.stopReason).toBe('late');
		expect(await runOrderMail(db, ENV, later(40), mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
	});

	it('stops a press once the service has passed', async () => {
		const db = await ready();
		const out = (await press(db, await reachableKeys(db))) as { ok: true; sendId: string };
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, new Date('2026-12-07T15:00:00Z'), mail.deps)).toBe(0);
		expect((await getOrderSend(db, out.sendId))!.stopReason).toBe('past');
		expect(mail.fetch).not.toHaveBeenCalled();
	});

	it('stops a press when the order changed after it, and the leader may press again', async () => {
		const db = await ready();
		const keys = await reachableKeys(db);
		const out = (await press(db, keys)) as { ok: true; sendId: string };
		const v = (await getServiceOrder(db, SUNDAY, 'Traditional'))!.version;
		const saved = await applyOrderAction(
			db,
			LEAD,
			'Lee',
			{ kind: 'save', ...base, items: [ITEMS[0]], version: v },
			{ today: TODAY, now: NOW }
		);
		expect(saved.ok).toBe(true);
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, later(5), mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
		expect((await getOrderSend(db, out.sendId))!.stopReason).toBe('changed');
		// The editor says "Not sent" and why, and offers the send again.
		const ed = await orderEditor(
			db,
			{ roles: LEAD, rota: 'Lee', person: 'Lee', acting: false },
			{ date: SUNDAY, today: TODAY, rows: await servicesInRange(db, SUNDAY, SUNDAY), team: null },
			{ on: true, test: false, off: null }
		);
		const svc = ed!.services.find((x) => x.service === 'Traditional')!;
		expect(svc.send).toMatchObject({
			state: 'stopped',
			reason: 'the order changed after Send was pressed'
		});
		const again = await press(db, keys, { now: later(6) });
		expect(again).toMatchObject({ ok: true });
		expect(await runOrderMail(db, ENV, later(7), mail.deps)).toBe(keys.length);
	});

	it('stops a press when a switch goes off, and never wakes it when it comes back on', async () => {
		const db = await ready();
		const out = (await press(db, await reachableKeys(db))) as { ok: true; sendId: string };
		await leadersSwitch(db, false);
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, later(1), mail.deps)).toBe(0);
		expect((await getOrderSend(db, out.sendId))!.stopReason).toBe('switched-off');
		await leadersSwitch(db, true);
		expect(await runOrderMail(db, ENV, later(2), mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
	});

	it('never delivers a row written while a switch was off', async () => {
		const db = await ready();
		const order = (await getServiceOrder(db, SUNDAY, 'Traditional'))!;
		const r = await recordOrderSend(
			db,
			{
				serviceId: SUNDAY,
				service: 'Traditional',
				orderVersion: order.version,
				items: order.items,
				people: ['Robin'],
				note: '',
				test: false,
				mailOn: false,
				by: 'Lee'
			},
			NOW
		);
		expect(r.ok).toBe(true);
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, NOW, mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
		expect((await getOrderSend(db, (r as { send: { id: string } }).send.id))!.stopReason).toBe(
			'switched-off'
		);
	});

	it("shows a child's copy as going to their guardian, and sends it there, by the same function", async () => {
		const db = await ready();
		// Riley (on the service) has no address of their own; Jamie on the Roster is their guardian.
		await db.prepare(`UPDATE people SET email = '', guardian = 'Jamie' WHERE rota = 'Riley'`).run();
		const r = await review(db);
		const riley = r.people.find((p) => p.key === 'Riley')!;
		expect(riley).toMatchObject({ reachable: true, guardian: true });
		expect(r.people.find((p) => p.key === 'Robin')).toMatchObject({ guardian: false });
		// Still no address on the page.
		expect(JSON.stringify(r)).not.toMatch(/@example\.com/);
		const keys = r.people.filter((p) => p.reachable).map((p) => p.key);
		expect(await press(db, keys)).toMatchObject({ ok: true });
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, NOW, mail.deps)).toBe(keys.length);
		const forRiley = mail.sent.filter((m) => m.subject.startsWith('For Riley'));
		expect(forRiley.map((m) => m.to)).toEqual(['jamie@example.com']);
		expect(mail.sent.map((m) => m.to)).not.toContain('riley@example.com');
	});

	it('carries a send over BATCH into the next pull, with nobody twice and nobody lost', async () => {
		const db = await ready();
		const extra = BATCH + 5;
		for (let i = 0; i < extra; i++) {
			db.raw
				.prepare(
					`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
					 VALUES (?, ?, ?, 1, '2026-11-01', '2026-11-01')`
				)
				.run(`u-${i}`, `Guest ${i}`, `guest${i}@example.org`);
			await setOrderPerson(db, { person: `guest:u-${i}`, mode: 'always', by: 'Lee' }, NOW);
		}
		const keys = await reachableKeys(db);
		expect(keys.length).toBeGreaterThan(BATCH);
		const out = (await press(db, keys)) as { ok: true; sendId: string };
		const mail = fakeMail();
		expect(await runOrderMail(db, ENV, later(1), mail.deps)).toBe(BATCH);
		expect((await getOrderSend(db, out.sendId))!.doneAt).toBeNull();
		// The next pull is past the 30-minute pickup window: a started send still finishes.
		expect(await runOrderMail(db, ENV, later(35), mail.deps)).toBe(keys.length - BATCH);
		expect(await runOrderMail(db, ENV, later(40), mail.deps)).toBe(0);
		const to = mail.sent.map((m) => m.to);
		expect(to).toHaveLength(keys.length);
		expect(new Set(to).size).toBe(keys.length);
		expect((await getOrderSend(db, out.sendId))!.doneAt).not.toBeNull();
	});

	it('signs the print link for one send, and refuses an altered one', async () => {
		const token = await signOrderToken(SECRET, 'send-1');
		expect(await verifyOrderToken(SECRET, token)).toBe('send-1');
		expect(await verifyOrderToken(SECRET, token.slice(0, -2) + 'xx')).toBeNull();
		expect(await verifyOrderToken('another-secret-entirely-here', token)).toBeNull();
		expect(await verifyOrderToken(undefined, token)).toBeNull();
	});
});
