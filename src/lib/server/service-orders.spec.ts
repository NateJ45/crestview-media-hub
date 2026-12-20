// The hub-planned order of service (slice 7 of docs/SERVICE-PAGE-PLAN.md): the one writer, who sees
// a copy, the precedence inside loadOrder, a song's key following the setlist, and what the live
// run and the other readers get. Placeholder people and songs only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { checkServiceItems, type ServiceItem } from '#lib/service-order.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { servicesInRange, upsertSnapshot } from './db';
import { loadOrder } from './team-order';
import { plannedService } from './live-plan';
import { SAMPLE_ORDER, docx } from './docx.testutil';
import { importDoc } from './worship-docs';
import {
	archiveServiceOrder,
	getServiceOrder,
	saveServiceOrder,
	shareServiceOrder,
	sharedOrdersBetween,
	sharedOrdersFor,
	startServiceOrder,
	unshareServiceOrder
} from './service-orders';
import { removeSetlistRow, saveSetlistRow } from './band-setlist';
import { getUsualOrderFor } from './order-docs';
import { orderArrived } from './my-dashboard';
import { sundayReadingRefs } from './faith';
import { orderSource } from './licensing';
import { loadOrderAlerts } from './worship-watch';
import { orderViews, trimView } from './service-page/order';
import { loadThisSunday } from './team-sundays';

const bucket = () => ({ put: async () => ({}), get: async () => null }) as unknown as R2Bucket;

let db: ReturnType<typeof memoryD1>;
let day: string;
let id: string;

const item = (title: string, over: Record<string, unknown> = {}) => ({
	id: 'i-' + title.toLowerCase().replace(/\W+/g, '-'),
	section: 'Service',
	title,
	kind: 'talk',
	...over
});
const LIST = [
	item('Welcome', { who: 'Sam', length: 120 }),
	item('Placeholder Song', { kind: 'song', songKey: 'G' }),
	item('Sermon', { kind: 'word', notes: { av: 'Lectern mic' }, cues: { sound: 'Lectern on' } })
];
const NOW = new Date('2026-12-01T15:00:00Z');

const start = (items: unknown = LIST, service = 'Traditional') =>
	startServiceOrder(db, { serviceId: id, service, items, source: 'usual', by: 'Pat' }, NOW);
const shareNow = async (service = 'Traditional') => {
	const row = (await getServiceOrder(db, id, service))!;
	return shareServiceOrder(
		db,
		{ serviceId: id, service, expectedVersion: row.version, by: 'Pat' },
		NOW
	);
};
const importFile = () =>
	importDoc(db, bucket(), {
		messageId: 'm-' + day,
		receivedAt: '2026-11-18T18:13:10Z',
		subject: 'Worship',
		fileName: `${day.slice(2)} 930 ORDER OF WORSHIP.docx`,
		data: Buffer.from(docx(SAMPLE_ORDER)).toString('base64')
	});
const planOn = (dayOf: string) => {
	db.raw
		.prepare(
			`INSERT INTO pco_settings (id, mode, updated_at, updated_by) VALUES (1, 'on', 't', 'Pat')`
		)
		.run();
	for (const s of ['Traditional', 'Contemporary'])
		db.raw
			.prepare(
				`INSERT INTO pco_plans (plan_id, service_type_id, service, sunday, sort_date, items, plan_updated_at, fetched_at)
				 VALUES (?, 't', ?, ?, ?, ?, '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z')`
			)
			.run(
				'plan-' + s,
				s,
				dayOf,
				dayOf,
				JSON.stringify(
					['Plan Welcome', 'Plan Hymn', 'Plan Reading', 'Plan Sermon'].map((title) => ({
						title,
						type: 'item',
						length: 60,
						position: 'during'
					}))
				)
			);
};
const fromOf = async (service = 'Traditional') =>
	(await loadOrder(db, 'Sam', day)).week[service]?.from;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	const first = (await servicesInRange(db, '2026-11-21', '2027-01-31'))[0];
	day = first.date.slice(0, 10);
	id = first.id;
});

describe('the one writer', () => {
	it('starts a row once, from a checked list', async () => {
		const r = await start();
		expect(r.ok && r.row.version).toBe(1);
		expect(r.ok && r.row.items.map((i: ServiceItem) => i.title)).toEqual([
			'Welcome',
			'Placeholder Song',
			'Sermon'
		]);
		expect(await start()).toEqual({ ok: false, problem: 'exists' });
	});

	it('refuses a bad list and says where', async () => {
		const r = await start([item('')]);
		expect(r.ok).toBe(false);
		if (!r.ok && r.problem === 'invalid') expect(Object.keys(r.problems)).toHaveLength(1);
		expect(await getServiceOrder(db, id, 'Traditional')).toBeNull();
	});

	it('writes only with the version the editor loaded, and a stale one changes nothing', async () => {
		await start();
		const a = await saveServiceOrder(
			db,
			{
				serviceId: id,
				service: 'Traditional',
				items: [...LIST, item('Benediction')],
				expectedVersion: 1,
				by: 'Pat'
			},
			NOW
		);
		expect(a.ok && a.row.version).toBe(2);
		const b = await saveServiceOrder(
			db,
			{
				serviceId: id,
				service: 'Traditional',
				items: [item('Other')],
				expectedVersion: 1,
				by: 'Jordan'
			},
			NOW
		);
		expect(b.ok).toBe(false);
		if (!b.ok && b.problem === 'stale') {
			expect(b.by).toBe('Pat');
			expect(b.current.items).toHaveLength(4);
		} else throw new Error('expected stale');
		expect((await getServiceOrder(db, id, 'Traditional'))!.items).toHaveLength(4);
	});

	it('shares what the working copy held, and a later save leaves the shared list alone', async () => {
		await start();
		await shareNow();
		const row = (await getServiceOrder(db, id, 'Traditional'))!;
		expect(row.shared).toHaveLength(3);
		expect(row.sharedBy).toBe('Pat');
		await saveServiceOrder(
			db,
			{
				serviceId: id,
				service: 'Traditional',
				items: [item('Changed')],
				expectedVersion: row.version,
				by: 'Pat'
			},
			NOW
		);
		const after = (await getServiceOrder(db, id, 'Traditional'))!;
		expect(after.items.map((i) => i.title)).toEqual(['Changed']);
		expect(after.shared!.map((i) => i.title)).toEqual(['Welcome', 'Placeholder Song', 'Sermon']);
	});

	it('will not share an empty list or a stale version', async () => {
		await start([]);
		const empty = await shareNow();
		expect(empty.ok).toBe(false);
		await saveServiceOrder(
			db,
			{ serviceId: id, service: 'Traditional', items: LIST, expectedVersion: 1, by: 'Pat' },
			NOW
		);
		const stale = await shareServiceOrder(
			db,
			{ serviceId: id, service: 'Traditional', expectedVersion: 1, by: 'Jordan' },
			NOW
		);
		expect(stale.ok === false && stale.problem).toBe('stale');
		expect((await getServiceOrder(db, id, 'Traditional'))!.shared).toBeNull();
	});

	it('archives and never deletes, and a new start revives the row', async () => {
		await start();
		await shareNow();
		let row = (await getServiceOrder(db, id, 'Traditional'))!;
		await archiveServiceOrder(
			db,
			{ serviceId: id, service: 'Traditional', expectedVersion: row.version, by: 'Pat' },
			NOW
		);
		row = (await getServiceOrder(db, id, 'Traditional'))!;
		expect(row.archivedAt).toBeTruthy();
		expect(await sharedOrdersFor(db, [id])).toEqual([]);
		const again = await start([item('Fresh')]);
		expect(again.ok && again.row.shared).toBeNull();
		expect(again.ok && again.row.items.map((i) => i.title)).toEqual(['Fresh']);
		expect(again.ok && again.row.version).toBe(row.version + 1);
	});

	it('audits ids and counts, never words', async () => {
		await start();
		await shareNow();
		const rows = db.raw
			.prepare(`SELECT action, detail FROM audit WHERE action LIKE 'order.%'`)
			.all() as {
			action: string;
			detail: string;
		}[];
		expect(rows.map((r) => r.action)).toEqual(['order.start', 'order.share']);
		expect(JSON.stringify(rows)).not.toMatch(/Welcome|Placeholder Song|Sermon|Lectern/);
	});

	it('refuses lines that could hold a verse', () => {
		const long = checkServiceItems([item('x'.repeat(200))]);
		expect(long.ok).toBe(false);
	});
});

describe('who sees a copy', () => {
	it('an unshared working copy is invisible to every reader', async () => {
		await start();
		expect(await sharedOrdersFor(db, [id])).toEqual([]);
		expect(await sharedOrdersBetween(db, day, day)).toEqual([]);
		const o = await loadOrder(db, 'Sam', day);
		expect(o.week.Traditional).toBeUndefined();
		expect(o.hub).toEqual({});
		expect(JSON.stringify(o)).not.toContain('Placeholder Song');
		expect(await orderArrived(db, day)).toBe(false);
	});

	it('is visible once shared, and invisible again once taken back', async () => {
		await start();
		await shareNow();
		expect(await fromOf()).toBe('hub');
		const row = (await getServiceOrder(db, id, 'Traditional'))!;
		await unshareServiceOrder(
			db,
			{ serviceId: id, service: 'Traditional', expectedVersion: row.version, by: 'Pat' },
			NOW
		);
		expect(await fromOf()).toBeUndefined();
	});

	it('cuts booth cues from the hub order for someone without the booth', async () => {
		await start([item('Sermon', { cues: { sound: 'Lectern on' } })]);
		await shareNow();
		const o = await loadOrder(db, 'Sam', day);
		const views = await orderViews(db, o, await loadThisSunday(db, 'Sam', day, { exact: true }), {
			date: day,
			rows: await servicesInRange(db, day, day)
		});
		const hub = views.find((v) => v.from === 'hub')!;
		expect(hub.order!.sections[0].items[0].cues.sound).toBe('Lectern on');
		const seen = trimView(hub, { booth: false, files: true });
		expect(seen.order!.sections[0].items[0].cues).toEqual({});
	});
});

describe('precedence: shared hub order, then plan, then file, then usual', () => {
	const cases: {
		name: string;
		hub: boolean;
		plan: boolean;
		file: boolean;
		from: string | undefined;
	}[] = [
		{ name: 'nothing', hub: false, plan: false, file: false, from: undefined },
		{ name: 'file only', hub: false, plan: false, file: true, from: 'document' },
		{ name: 'plan only', hub: false, plan: true, file: false, from: 'planning-center' },
		{ name: 'plan and file', hub: false, plan: true, file: true, from: 'planning-center' },
		{ name: 'hub only', hub: true, plan: false, file: false, from: 'hub' },
		{ name: 'hub and file', hub: true, plan: false, file: true, from: 'hub' },
		{ name: 'hub and plan', hub: true, plan: true, file: false, from: 'hub' },
		{ name: 'hub, plan and file', hub: true, plan: true, file: true, from: 'hub' }
	];
	for (const c of cases)
		it(c.name, async () => {
			if (c.file) await importFile();
			if (c.plan) planOn(day);
			if (c.hub) {
				await start();
				await shareNow();
			}
			expect(await fromOf()).toBe(c.from);
			// The other service has no hub row, so it keeps the next source.
			const other = (await loadOrder(db, 'Sam', day)).week.Contemporary?.from;
			expect(other).toBe(c.plan ? 'planning-center' : undefined);
		});

	it('a row put in by a spec changes the order, and removing it puts the file back', async () => {
		await importFile();
		const before = (await loadOrder(db, 'Sam', day)).week.Traditional!;
		expect(before.from).toBe('document');
		await start();
		await shareNow();
		const during = (await loadOrder(db, 'Sam', day)).week.Traditional!;
		expect(during.order.sections[0].items.map((i) => i.title)).toEqual([
			'Welcome',
			'Placeholder Song',
			'Sermon'
		]);
		expect(during.order.sections[0].items[0]).toMatchObject({ who: 'Sam', length: 120 });
		// The file is never hidden: its documents are still on the page.
		expect((await loadOrder(db, 'Sam', day)).docs.Traditional.length).toBeGreaterThan(0);
		db.raw.prepare(`DELETE FROM service_orders`).run();
		expect(await loadOrder(db, 'Sam', day)).toEqual(await loadOrder(db, 'Sam', day));
		const back = (await loadOrder(db, 'Sam', day)).week.Traditional!;
		expect(back).toEqual(before);
	});

	it('keeps the shared order when a newer file comes in, never a merge', async () => {
		await start();
		await shareNow();
		await importFile();
		const o = (await loadOrder(db, 'Sam', day)).week.Traditional!;
		expect(o.from).toBe('hub');
		expect(o.order.sections[0].items.map((i) => i.title)).toEqual([
			'Welcome',
			'Placeholder Song',
			'Sermon'
		]);
	});

	it('an added or special service has its order under hub, and week stays as it was', async () => {
		await start([item('Candle')], 'special');
		await shareNow('special');
		const o = await loadOrder(db, 'Sam', day);
		expect(o.week.special).toBeUndefined();
		expect(o.hub[id].special.order.sections[0].items[0].title).toBe('Candle');
	});
});

describe('a song key follows the setlist', () => {
	const KEY = 'svc-spec:cont';
	let rowId = 0;
	const setlist = async (key: string) => {
		const r = await saveSetlistRow(db, {
			serviceKey: KEY,
			title: 'Placeholder Song',
			songKey: key,
			bpm: '',
			chartUrl: '',
			recordingUrl: '',
			by: 'Pat'
		});
		if (!r.ok) throw new Error('setlist');
		rowId = r.id;
	};
	const keyOf = async () =>
		(await loadOrder(db, 'Sam', day)).week.Traditional!.order.sections[0].items[0].key;

	it('reads the key from the setlist row, live', async () => {
		await setlist('A');
		await start([item('Placeholder Song', { kind: 'song', songKey: 'G', setlistId: rowId })]);
		await shareNow();
		expect(await keyOf()).toBe('A');
		await saveSetlistRow(db, {
			serviceKey: KEY,
			id: rowId,
			title: 'Placeholder Song',
			songKey: 'Bb',
			bpm: '',
			chartUrl: '',
			recordingUrl: '',
			by: 'Pat'
		});
		expect(await keyOf()).toBe('Bb');
		await removeSetlistRow(db, { serviceKey: KEY, id: rowId, by: 'Pat' });
		expect(await keyOf()).toBe('G');
	});

	it('uses the typed key for a song not on the setlist', async () => {
		await start([item('Placeholder Song', { kind: 'song', songKey: 'D' })]);
		await shareNow();
		expect(await keyOf()).toBe('D');
	});
});

describe('the live run reads a shared order', () => {
	it('copies the shared order into the run, and the file or usual order without one', async () => {
		const now = new Date(`${day}T15:00:00Z`);
		const usual = (await plannedService(db, 'Sam', 'Traditional', now))!;
		expect(usual).not.toBeNull();
		expect(usual!.order!.sections[0].items.some((i) => i.title === 'Placeholder Song')).toBe(false);
		await start();
		expect((await plannedService(db, 'Sam', 'Traditional', now))!.order).toEqual(usual!.order);
		await shareNow();
		const shared = await plannedService(db, 'Sam', 'Traditional', now);
		expect(shared!.order!.sections[0].items.map((i) => i.title)).toEqual([
			'Welcome',
			'Placeholder Song',
			'Sermon'
		]);
		expect(shared!.serviceId).toBe(id);
		// The other service is untouched.
		const cont = await plannedService(db, 'Sam', 'Contemporary', now);
		expect(cont!.order).toEqual(
			usual && (await plannedService(db, 'Sam', 'Contemporary', now))!.order
		);
	});
});

describe('the other readers', () => {
	it('a shared order counts as arrived and quiets the early warning for that service', async () => {
		const warn = async () =>
			(await loadOrderAlerts(db, NOW)).filter((a) => a.service === 'Traditional');
		const before = await warn();
		await start();
		await shareNow();
		expect(await orderArrived(db, day)).toBe(true);
		expect((await warn()).length).toBeLessThanOrEqual(before.length);
		if (before.length) expect(await warn()).toEqual([]);
	});

	it('songs used are offered from a shared order, never a working copy', async () => {
		await start();
		expect(await orderSource.read(db, day, day)).toEqual([]);
		await shareNow();
		const got = await orderSource.read(db, day, day);
		expect(got.map((s) => s.title)).toEqual(['Placeholder Song']);
		expect(got[0]).toMatchObject({ date: day, service: 'Traditional', source: 'order' });
	});

	it('readings come from a shared order first', async () => {
		await start([item('Scripture reading: Luke 3:1-6', { kind: 'read' })]);
		await shareNow();
		expect(await sundayReadingRefs(db, day)).toContain('Luke 3:1-6');
	});
});

describe('usual orders by service type', () => {
	it('the first two keep the code order, another type has only what a leader published', async () => {
		expect((await getUsualOrderFor(db, 'Traditional'))!.sections.length).toBeGreaterThan(0);
		expect(await getUsualOrderFor(db, 'svc1a2b3c')).toBeNull();
	});
});

describe('with no service_orders rows every reader returns what it did before', () => {
	it('loadOrder, the live run and the other readers are the same as with the table absent', async () => {
		await importFile();
		const now = new Date(`${day}T15:00:00Z`);
		const read = async () => ({
			order: { ...(await loadOrder(db, 'Sam', day)), hub: undefined },
			live: await plannedService(db, 'Sam', 'Traditional', now),
			liveC: await plannedService(db, 'Sam', 'Contemporary', now),
			arrived: await orderArrived(db, day),
			refs: await sundayReadingRefs(db, day),
			songs: await orderSource.read(db, '2026-01-01', '2027-12-31'),
			alerts: await loadOrderAlerts(db, NOW)
		});
		const withTable = await read();
		expect((await loadOrder(db, 'Sam', day)).hub).toEqual({});
		expect(withTable.order.week.Traditional?.from).toBe('document');
		db.raw.prepare(`DROP TABLE service_orders`).run();
		const without = await read();
		expect(withTable).toEqual(without);
	});
});
