// Sending the order of service (docs/SERVICE-PAGE-PLAN.md section 4 "The send", slice 9) over the
// real migrations (node:sqlite), with a FAKE mail service: every "email" here is a call to a fake
// fetch that records what would have gone. Nothing leaves the machine. Placeholder people only.
//
// The safety rules under test: nothing is sent on save or share; nothing without worship.manage;
// the review's list is exactly who gets it; test mode sends every one to the test address only; a
// double press sends once; someone switched off or left out gets nothing; no sender means no send.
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
import { getOrderSend, setOrderPerson } from './order-sends';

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
	ADMIN_EMAILS: 'jordan@example.com robin@example.com'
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

async function ready(): Promise<Db> {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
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
	opts: { env?: SendEnv; roles?: AnyRole[]; version?: number; count?: number } = {}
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
		{ today: TODAY, now: NOW }
	);
}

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

	it('signs the print link for one send, and refuses an altered one', async () => {
		const token = await signOrderToken(SECRET, 'send-1');
		expect(await verifyOrderToken(SECRET, token)).toBe('send-1');
		expect(await verifyOrderToken(SECRET, token.slice(0, -2) + 'xx')).toBeNull();
		expect(await verifyOrderToken('another-secret-entirely-here', token)).toBeNull();
		expect(await verifyOrderToken(undefined, token)).toBeNull();
	});
});
