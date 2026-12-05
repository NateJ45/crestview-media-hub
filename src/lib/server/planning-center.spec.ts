// Planning Center plans into the worship order, against recorded-shape placeholder answers in
// fixtures/planning-center (fake songs and plans; never the real API).
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { planToOrder, readItems, serviceOfType } from '#lib/planning-center.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { servicesInRange, upsertSnapshot } from './db';
import { loadOrder } from './team-order';
import { importDoc } from './worship-docs';
import { docx, SAMPLE_ORDER } from './docx.testutil';
import { loadOrderAlerts } from './worship-watch';
import {
	handlePcoWebhook,
	pcoPlansFor,
	pcoState,
	refreshPlanningCenter,
	setPcoOn,
	setPcoTypes,
	webhookSigned,
	PCO_API
} from './planning-center';

const dir = new URL('../../../fixtures/planning-center/', import.meta.url);
const answer = (name: string) => JSON.parse(readFileSync(new URL(name, dir), 'utf8')) as unknown;

const ENV = { PCO_APP_ID: 'app-placeholder', PCO_SECRET: 'secret-placeholder' };
const NOW = new Date('2026-12-04T15:00:00Z');

/** A fake Planning Center: the recorded answers by path, and every URL it was asked for. */
function fakePco(overrides: Record<string, unknown> = {}) {
	const asked: { url: string; auth: string | null }[] = [];
	const fetcher = async (url: string, init: RequestInit) => {
		asked.push({ url, auth: new Headers(init.headers).get('authorization') });
		const path = url.slice(PCO_API.length).split('?')[0];
		if (path in overrides) {
			const o = overrides[path];
			return o instanceof Response ? o : new Response(JSON.stringify(o));
		}
		const file =
			path === '/service_types'
				? 'service_types.json'
				: /^\/service_types\/(\d+)\/plans$/.test(path)
					? `plans_${path.split('/')[2]}.json`
					: /\/plans\/(\d+)\/items$/.test(path)
						? `items_${path.split('/')[4]}.json`
						: null;
		if (!file) return new Response('{}', { status: 404 });
		try {
			return new Response(JSON.stringify(answer(file)));
		} catch {
			return new Response(JSON.stringify({ data: [] }));
		}
	};
	return { fetcher, asked };
}

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('readers and the map to an order', () => {
	it('reads items in plan order, keeping only titles, types, lengths and positions', () => {
		const items = readItems(answer('items_5101.json'));
		expect(items.map((i) => i.title)).toEqual([
			'Welcome',
			'Worship',
			'Placeholder Song One',
			'Placeholder Song Two',
			'Message',
			''
		]);
		for (const i of items)
			expect(Object.keys(i).sort()).toEqual(['length', 'position', 'title', 'type']);
	});

	it('leaves out headers, pre- and post-service items and untitled items, never inventing one', () => {
		const order = planToOrder({
			sunday: '2026-12-06',
			title: 'Advent 2',
			series: 'Waiting Well',
			items: readItems(answer('items_5001.json'))
		})!;
		expect(order.header).toEqual(['2026-12-06', 'Advent 2', 'Waiting Well']);
		expect(order.items.map((i) => [i.heading, i.title, i.kind])).toEqual([
			['PRELUDE', '', 'song'],
			['CALL TO WORSHIP', '', 'talk'],
			['HYMN OF PRAISE', 'Placeholder Hymn One', 'song'],
			['SCRIPTURE READING', '', 'read'],
			['SERMON', '', 'word']
		]);
		expect(order.items[2].length).toBe(225);
		expect(order.items[2].notes).toEqual(['3:45']);
	});

	it('gives no order for a plan with nothing in the service', () => {
		expect(planToOrder({ sunday: 'x', title: '', series: '', items: [] })).toBeNull();
		expect(
			planToOrder({
				sunday: 'x',
				title: '',
				series: '',
				items: [{ title: 'Countdown', type: 'media', length: 300, position: 'pre' }]
			})
		).toBeNull();
	});

	it('works out the service from the name unless an admin picked', () => {
		const none = { traditional: null, contemporary: null };
		expect(serviceOfType({ id: '1', name: 'Traditional 9:30' }, none)).toBe('Traditional');
		expect(serviceOfType({ id: '2', name: 'Contemporary' }, none)).toBe('Contemporary');
		expect(serviceOfType({ id: '3', name: 'Youth night' }, none)).toBeNull();
		const picked = { traditional: '3', contemporary: null };
		expect(serviceOfType({ id: '3', name: 'Youth night' }, picked)).toBe('Traditional');
		expect(serviceOfType({ id: '1', name: 'Traditional 9:30' }, picked)).toBeNull();
		expect(serviceOfType({ id: '2', name: 'Contemporary' }, picked)).toBe('Contemporary');
	});
});

describe('the fetch', () => {
	it('does nothing without the token, or while switched off', async () => {
		const { fetcher, asked } = fakePco();
		expect(await refreshPlanningCenter(db, {}, { now: NOW, fetcher })).toBe('no-token');
		expect(await refreshPlanningCenter(db, ENV, { now: NOW, fetcher })).toBe('off');
		await setPcoOn(db, false, 'Admin', NOW);
		expect(await refreshPlanningCenter(db, ENV, { now: NOW, fetcher })).toBe('off');
		expect(asked).toEqual([]);
	});

	it('stores our two services’ plans with titles, lengths and order only', async () => {
		await setPcoOn(db, true, 'Admin', NOW);
		const { fetcher, asked } = fakePco();
		expect(await refreshPlanningCenter(db, ENV, { now: NOW, fetcher })).toEqual({
			ok: true,
			plans: 2
		});
		expect(
			asked.every((a) => a.auth === `Basic ${btoa('app-placeholder:secret-placeholder')}`)
		).toBe(true);
		// The youth type is never asked for, and no people endpoint ever is.
		expect(asked.some((a) => a.url.includes('/service_types/1003/'))).toBe(false);
		expect(asked.some((a) => /team|people|person|schedule/.test(a.url))).toBe(false);
		const stored = JSON.stringify(db.raw.prepare(`SELECT * FROM pco_plans`).all());
		expect(stored).not.toMatch(/Placeholder note|sermon notes|Placeholder details|key_name/);
		const plans = await pcoPlansFor(db, '2026-12-06');
		expect(plans.Traditional?.title).toBe('Advent 2');
		expect(plans.Contemporary?.items.map((i) => i.title)[0]).toBe('Welcome');
		const state = await pcoState(db, ENV, NOW);
		expect(state.types.map((t) => t.name)).toEqual([
			'Traditional 9:30',
			'Contemporary 11:00',
			'Youth night'
		]);
		expect(state.upcoming).toEqual({ Traditional: 1, Contemporary: 1 });
		expect(state.on).toBe(true);
	});

	it('fetches at most every 10 minutes, and a webhook at most every minute', async () => {
		await setPcoOn(db, true, 'Admin', NOW);
		const { fetcher } = fakePco();
		await refreshPlanningCenter(db, ENV, { now: NOW, fetcher });
		const later = new Date(NOW.getTime() + 2 * 60_000);
		expect(await refreshPlanningCenter(db, ENV, { now: later, fetcher })).toBe('too-soon');
		expect(await refreshPlanningCenter(db, ENV, { now: later, fetcher, webhook: true })).toEqual({
			ok: true,
			plans: 2
		});
	});

	it('mirrors a deleted upcoming plan away and keeps the problem in plain words', async () => {
		await setPcoOn(db, true, 'Admin', NOW);
		await refreshPlanningCenter(db, ENV, { now: NOW, fetcher: fakePco().fetcher });
		const gone = fakePco({ '/service_types/1002/plans': { data: [] } });
		const later = new Date(NOW.getTime() + 11 * 60_000);
		await refreshPlanningCenter(db, ENV, { now: later, fetcher: gone.fetcher });
		expect(Object.keys(await pcoPlansFor(db, '2026-12-06'))).toEqual(['Traditional']);
		const refused = fakePco({ '/service_types': new Response('no', { status: 401 }) });
		const r = await refreshPlanningCenter(db, ENV, {
			now: new Date(later.getTime() + 11 * 60_000),
			fetcher: refused.fetcher
		});
		expect(r).toEqual({ ok: false, problem: expect.stringMatching(/refused the token/) });
		expect((await pcoState(db, ENV)).problem).toMatch(/refused the token/);
		// The stored plans stay as they were.
		expect(Object.keys(await pcoPlansFor(db, '2026-12-06'))).toEqual(['Traditional']);
	});

	it('never throws, even when Planning Center does not answer', async () => {
		await setPcoOn(db, true, 'Admin', NOW);
		const r = await refreshPlanningCenter(db, ENV, {
			now: NOW,
			fetcher: async () => {
				throw new Error('offline');
			}
		});
		expect(r).toEqual({ ok: false, problem: 'Planning Center did not answer.' });
	});

	it('picks service types, refusing one type for both services or an unknown one', async () => {
		await setPcoOn(db, true, 'Admin', NOW);
		await refreshPlanningCenter(db, ENV, { now: NOW, fetcher: fakePco().fetcher });
		expect(await setPcoTypes(db, { traditional: '1001', contemporary: '1001' }, 'Admin')).toBe(
			'same'
		);
		expect(await setPcoTypes(db, { traditional: '9999', contemporary: null }, 'Admin')).toBe(
			'unknown'
		);
		expect(await setPcoTypes(db, { traditional: '1003', contemporary: null }, 'Admin')).toBe('ok');
		const later = new Date(NOW.getTime() + 60_000);
		await refreshPlanningCenter(db, ENV, { now: later, fetcher: fakePco().fetcher });
		// Youth night is now Traditional (it has no plans); the old Traditional plan has gone.
		expect(Object.keys(await pcoPlansFor(db, '2026-12-06'))).toEqual(['Contemporary']);
	});

	it('hides stored plans while switched off', async () => {
		await setPcoOn(db, true, 'Admin', NOW);
		await refreshPlanningCenter(db, ENV, { now: NOW, fetcher: fakePco().fetcher });
		await setPcoOn(db, false, 'Admin', NOW);
		expect(await pcoPlansFor(db, '2026-12-06')).toEqual({});
	});
});

describe('the webhook', () => {
	const SECRET = 'webhook-placeholder';
	const body = JSON.stringify({
		data: [
			{
				type: 'EventDelivery',
				attributes: { name: 'services.v2.events.plan.updated', payload: '{}' }
			}
		]
	});
	async function sign(text: string, secret = SECRET) {
		const key = await crypto.subtle.importKey(
			'raw',
			new TextEncoder().encode(secret),
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign']
		);
		const mac = new Uint8Array(
			await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text))
		);
		return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
	}
	const req = (text: string, sig: string | null) =>
		new Request('https://hub.test/api/pco', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				...(sig ? { 'x-pco-webhooks-authenticity': sig } : {})
			},
			body: text
		});

	it('checks the signature in constant time', async () => {
		expect(await webhookSigned(SECRET, body, await sign(body))).toBe(true);
		expect(await webhookSigned(SECRET, body + ' ', await sign(body))).toBe(false);
		expect(await webhookSigned(SECRET, body, await sign(body, 'other'))).toBe(false);
		expect(await webhookSigned(SECRET, body, 'not-hex')).toBe(false);
	});

	it('is a 404 without its secret and writes nothing before the signature checks out', async () => {
		let touched = 0;
		const watched = new Proxy(db, {
			get(t, k) {
				if (k === 'prepare' || k === 'batch' || k === 'exec') touched++;
				const v = Reflect.get(t, k);
				return typeof v === 'function' ? v.bind(t) : v;
			}
		});
		const jobs: Promise<unknown>[] = [];
		const later = (p: Promise<unknown>) => jobs.push(p);
		expect((await handlePcoWebhook(watched, {}, req(body, null), later)).status).toBe(404);
		const env = { ...ENV, PCO_WEBHOOK_SECRET: SECRET };
		expect((await handlePcoWebhook(watched, env, req(body, null), later)).status).toBe(401);
		expect(
			(await handlePcoWebhook(watched, env, req(body, await sign(body, 'x')), later)).status
		).toBe(401);
		const big = 'x'.repeat(70_000);
		expect((await handlePcoWebhook(watched, env, req(big, await sign(big)), later)).status).toBe(
			413
		);
		expect(touched).toBe(0);
		expect(jobs).toEqual([]);
	});

	it('fetches again after a verified plan change', async () => {
		await setPcoOn(db, true, 'Admin', NOW);
		const env = { ...ENV, PCO_WEBHOOK_SECRET: SECRET };
		const jobs: Promise<unknown>[] = [];
		const { fetcher, asked } = fakePco();
		const res = await handlePcoWebhook(
			db,
			env,
			req(body, await sign(body)),
			(p) => jobs.push(p),
			fetcher
		);
		expect(res.status).toBe(200);
		await Promise.all(jobs);
		expect(asked.length).toBeGreaterThan(0);
		// Any other event is acknowledged and changes nothing.
		const other = JSON.stringify({
			data: [{ attributes: { name: 'services.v2.events.song.created' } }]
		});
		const more: Promise<unknown>[] = [];
		await handlePcoWebhook(db, env, req(other, await sign(other)), (p) => more.push(p), fetcher);
		expect(more).toEqual([]);
	});
});

describe('the order page and a live run', () => {
	const bucket = () => ({ put: async () => ({}), get: async () => null }) as unknown as R2Bucket;
	let day: string;
	beforeEach(async () => {
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		day = (await servicesInRange(db, '2026-11-21', '2027-01-31'))[0].date.slice(0, 10);
	});

	/** The fixture plans, moved to the rota's first service day. */
	async function plansOn(date: string) {
		await setPcoOn(db, true, 'Admin', NOW);
		await refreshPlanningCenter(db, ENV, { now: NOW, fetcher: fakePco().fetcher });
		db.raw.prepare(`UPDATE pco_plans SET sunday = ?`).run(date);
	}

	const importOrder = (date: string) =>
		importDoc(db, bucket(), {
			messageId: 'm-' + date,
			receivedAt: '2026-11-18T18:13:10Z',
			subject: 'Worship',
			fileName: `${date.slice(2)} 930 ORDER OF WORSHIP.docx`,
			data: Buffer.from(docx(SAMPLE_ORDER)).toString('base64')
		});

	it('uses the import alone when there is no plan', async () => {
		await importOrder(day);
		const o = await loadOrder(db, 'Sam', day);
		expect(o.week.Traditional?.from).toBe('document');
	});

	it('lets a plan win over the import for the same Sunday and service', async () => {
		await importOrder(day);
		await plansOn(day);
		const o = await loadOrder(db, 'Sam', day);
		expect(o.week.Traditional?.from).toBe('planning-center');
		expect(o.week.Traditional?.order.sections[0].items.map((i) => i.title)).toEqual([
			'Prelude',
			'Call to worship',
			'Hymn of praise',
			'Scripture reading',
			'Sermon'
		]);
		expect(o.week.Traditional?.order.sections[0].items[2].detail).toBe(
			'Placeholder Hymn One · 3:45'
		);
		// The planner's document is still on the page.
		expect(o.docs.Traditional.length).toBeGreaterThan(0);
		expect(o.week.Contemporary?.from).toBe('planning-center');
	});

	it('falls back to the import when switched off', async () => {
		await importOrder(day);
		await plansOn(day);
		await setPcoOn(db, false, 'Admin', NOW);
		const o = await loadOrder(db, 'Sam', day);
		expect(o.week.Traditional?.from).not.toBe('planning-center');
	});

	it('quiets the early warning for a service a plan covers', async () => {
		const before = await loadOrderAlerts(db, NOW);
		await plansOn(day);
		const after = await loadOrderAlerts(db, NOW);
		expect(after.length).toBeLessThanOrEqual(before.length);
		expect(after.some((a) => a.day === day)).toBe(false);
	});
});
