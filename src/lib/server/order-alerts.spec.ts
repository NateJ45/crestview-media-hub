// Telling people an order changed (docs/FEATURE-RULES.md "When the order changes"), over the real
// migrations: only after "Show" of a list already shown, joined when close together, only to people
// on that service, and "Seen it" for late ones. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { messageFor, pushable } from '#lib/push-rules.js';
import type { Snapshot } from '#lib/rota-types.js';
import type { ServiceItem } from '#lib/service-order.js';
import { blankItem } from '#lib/service-order-edit.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { servicesInRange } from './db';
import { forYou } from './for-you';
import { saveHubSettings } from './hub-settings';
import { lateChanges, markSeen, orderNotices } from './order-alerts';
import { seedRota } from './rota-seed.testutil';
import {
	saveServiceOrder,
	shareServiceOrder,
	startServiceOrder,
	type OrderWrite
} from './service-orders';
import { applyOrderAction } from './service-page/order-actions';
import { orderPart } from './service-page/order';

const SUNDAY = '2026-12-06';
const LEAD: AnyRole[] = ['worship:lead'];
// Contemporary that day: Lee on sound, Alex on ProPresenter. Morgan is on Traditional only.
const ON = 'Lee';
const OFF = 'Morgan';
/** Wednesday afternoon, church time. */
const WED = '2026-12-02T18:00:00Z';
/** Saturday 6:30pm, church time: after the late hour. */
const SAT = '2026-12-05T23:30:00Z';
const later = (at: string, min: number) => new Date(Date.parse(at) + min * 60_000).toISOString();
type Db = ReturnType<typeof memoryD1>;

async function ready() {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	const [row] = await servicesInRange(db, SUNDAY, SUNDAY);
	return { db, t: { date: SUNDAY, serviceId: row.id, service: 'Contemporary' } };
}
type T = Awaited<ReturnType<typeof ready>>['t'];
const count = async (db: Db) =>
	(await db.prepare('SELECT COUNT(*) AS n FROM service_order_alerts').first<{ n: number }>())!.n;

/** A leader's press, as the page sends it. */
async function press(
	db: Db,
	at: string,
	i: Parameters<typeof applyOrderAction>[3],
	person = 'Pat'
) {
	const r = await applyOrderAction(db, LEAD, `${person} Example`, i, {
		today: at.slice(0, 10),
		now: new Date(at),
		person
	});
	if (!r.ok) throw new Error(r.message);
	return r;
}
async function shown(db: Db, t: T, at = WED) {
	const a = await press(db, at, { kind: 'start', ...t, source: 'usual' });
	return press(db, at, { kind: 'share', ...t, version: a.version! });
}
/** One change, saved and then shown. */
async function change(
	db: Db,
	t: T,
	at: string,
	was: { version?: number; items?: ServiceItem[] },
	title: string,
	person = 'Pat',
	n = 0
) {
	const items = was.items!.map((i, k) => (k === n ? { ...i, title } : i));
	const s = await press(
		db,
		at,
		{ kind: 'save', ...t, version: was.version!, items } as never,
		person
	);
	return press(db, at, { kind: 'share', ...t, version: s.version! }, person);
}
const told = (db: Db, who: string, at: string) =>
	orderNotices(db, who, at.slice(0, 10), new Date(at));

describe('who is told, and when', () => {
	it('tells nobody about a draft, a save or the first time it is shown', async () => {
		const { db, t } = await ready();
		const first = await shown(db, t);
		expect(await count(db)).toBe(0);
		const items = first.items!.map((i, n) => (n ? i : { ...i, title: 'Only a draft' }));
		await press(db, WED, { kind: 'save', ...t, version: first.version!, items } as never);
		expect(await count(db)).toBe(0);
		expect(await told(db, ON, later(WED, 60))).toEqual([]);
	});

	it('tells the people on that service once it has settled, never the one who pressed', async () => {
		const { db, t } = await ready();
		await change(db, t, WED, await shown(db, t), 'A new opening', 'Alex');
		expect(await told(db, ON, later(WED, 5))).toEqual([]);
		const [n] = await told(db, ON, later(WED, 11));
		expect(n).toMatchObject({ date: SUNDAY, seenId: null, counts: '1 changed' });
		expect(n.lines.join()).toContain('A new opening');
		expect(await told(db, OFF, later(WED, 11))).toEqual([]);
		expect(await told(db, 'Alex', later(WED, 11))).toEqual([]);
		// Not once the service is under way, nor after it.
		expect(await told(db, ON, '2026-12-06T20:00:00Z')).toEqual([]);
		expect(await told(db, ON, '2026-12-07T14:00:00Z')).toEqual([]);
	});

	it('joins changes close together, and starts another after that', async () => {
		const { db, t } = await ready();
		const a = await change(db, t, WED, await shown(db, t), 'One');
		const b = await change(db, t, later(WED, 6), a, 'Two', 'Pat', 1);
		expect(await count(db)).toBe(1);
		expect(await told(db, ON, later(WED, 12))).toEqual([]);
		expect((await told(db, ON, later(WED, 17)))[0].counts).toBe('2 changed');
		await change(db, t, later(WED, 60), b, 'Three', 'Pat', 2);
		expect(await count(db)).toBe(2);
	});

	it('says nothing for a Show with nothing a reader would notice, or one taken off again', async () => {
		const { db, t } = await ready();
		const a = await shown(db, t);
		const same = await press(db, WED, { kind: 'share', ...t, version: a.version! });
		expect(await count(db)).toBe(0);
		const b = await change(db, t, WED, same, 'New words');
		await press(db, WED, { kind: 'unshare', ...t, version: b.version! });
		expect(await told(db, ON, later(WED, 30))).toEqual([]);
	});

	it('sends nothing for anything shown before this release', async () => {
		const { db, t } = await ready();
		// The same writes without this release's recorder, as they were made before it.
		const ok = (r: OrderWrite) => {
			if (!r.ok) throw new Error(r.problem);
			return r.row;
		};
		const items = [{ ...blankItem('Worship', () => 'one'), title: 'Opening' }];
		const now = new Date(WED);
		let row = ok(await startServiceOrder(db, { ...t, items, source: 'usual', by: 'Pat' }, now));
		row = ok(await shareServiceOrder(db, { ...t, by: 'Pat', expectedVersion: row.version }, now));
		row = ok(
			await saveServiceOrder(
				db,
				{
					...t,
					by: 'Pat',
					items: [{ ...items[0], title: 'Changed before' }],
					expectedVersion: row.version
				},
				now
			)
		);
		ok(await shareServiceOrder(db, { ...t, by: 'Pat', expectedVersion: row.version }, now));
		for (const at of [later(WED, 60), later(SAT, 60)]) {
			expect(await told(db, ON, at)).toEqual([]);
			const list = await forYou(db, {
				rota: ON,
				key: ON,
				roles: ['volunteer'],
				today: at.slice(0, 10),
				now: at
			});
			expect(list.items.filter((i) => i.kind === 'order-change')).toEqual([]);
		}
		expect(
			await lateChanges(db, SUNDAY, { person: ON, acting: false, leads: true }, '2026-12-05')
		).toEqual({});
		expect(await count(db)).toBe(0);
	});
});

describe('a late change', () => {
	it('is marked at once and asks for "Seen it", which a further change asks again', async () => {
		const { db, t } = await ready();
		const a = await change(db, t, SAT, await shown(db, t), 'A late hymn');
		const see = async (person: string, leads = false, acting = false) =>
			Object.values(await lateChanges(db, SUNDAY, { person, acting, leads }, '2026-12-05'))[0];
		expect(await see(ON)).toMatchObject({ ask: true, seen: false, people: null });
		expect((await see(ON)).ids).toHaveLength(1);
		expect(await see(OFF)).toMatchObject({ ask: false, seen: false, people: null });
		expect(await see(ON, false, true)).toMatchObject({ ask: false, seen: false });
		const lead = await see('Pat', true);
		expect(lead.people!.map((p) => p.name)).toEqual(expect.arrayContaining(['Lee', 'Alex']));
		expect(lead.people!.every((p) => !p.seen)).toBe(true);

		const [n] = await told(db, ON, later(SAT, 4));
		expect(n.seenId).toBe(lead.alertId);
		// Only someone on the service, and only for themselves.
		expect(await markSeen(db, OFF, lead.alertId, lead.change, '2026-12-05')).toBe(false);
		expect(await markSeen(db, ON, 999, lead.change, '2026-12-05')).toBe(false);
		expect(await markSeen(db, ON, lead.alertId, lead.change, '2026-12-07')).toBe(false);
		expect(await markSeen(db, ON, lead.alertId, lead.change, '2026-12-05')).toBe(true);
		expect(await told(db, ON, later(SAT, 5))).toEqual([]);
		expect(await see(ON)).toMatchObject({ ask: false, seen: true });
		expect((await see('Pat', true)).people!.find((p) => p.name === 'Lee')!.seen).toBe(true);

		await change(db, t, later(SAT, 20), a, 'And another', 'Pat', 1);
		expect(await count(db)).toBe(1);
		expect(await see(ON)).toMatchObject({ ask: true, seen: false });
		expect((await see(ON)).words.length).toBe(2);
		// A page still open on the first change cannot mark the second one seen.
		expect(await markSeen(db, ON, lead.alertId, lead.change, '2026-12-05')).toBe(false);
		expect(await see(ON)).toMatchObject({ ask: true, seen: false });
		expect(await told(db, ON, later(SAT, 24))).toHaveLength(1);
	});

	it('starts at the hour leaders set', async () => {
		const { db, t } = await ready();
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, orderLateHour: 20 }, 'test', 'Pat');
		await change(db, t, SAT, await shown(db, t), 'Not late yet');
		expect(
			await lateChanges(db, SUNDAY, { person: ON, acting: false, leads: true }, '2026-12-05')
		).toEqual({});
	});

	it('is on the page for everyone who reads the order, with names for leaders only', async () => {
		const { db, t } = await ready();
		await change(db, t, SAT, await shown(db, t), 'A late hymn');
		const part = async (roles: AnyRole[], rota: string) =>
			(await orderPart(
				db,
				{ roles, rota, person: rota, acting: false },
				{
					date: SUNDAY,
					today: '2026-12-05',
					rows: await servicesInRange(db, SUNDAY, SUNDAY),
					team: null
				}
			))!;
		const reader = await part(['volunteer'], ON);
		const late = Object.values(reader.late)[0];
		expect(reader.views.map((v) => v.key)).toContain(Object.keys(reader.late)[0]);
		expect(late).toMatchObject({ ask: true, people: null });
		expect(Object.values((await part(LEAD, 'Pat')).late)[0].people!.length).toBeGreaterThan(0);
	});
});

describe('on a phone and in the list', () => {
	it('carries the day and counts, never an item or a name', async () => {
		const { db, t } = await ready();
		await change(db, t, SAT, await shown(db, t), 'A secret hymn');
		const at = later(SAT, 4);
		const list = async (roles: AnyRole[]) =>
			(await forYou(db, { rota: ON, key: ON, roles, today: '2026-12-05', now: at })).items.find(
				(i) => i.kind === 'order-change'
			)!;
		const item = await list(['volunteer']);
		expect(item).toMatchObject({ priority: 'answer', action: { type: 'order-seen' } });
		expect(item.lines!.join()).toContain('A secret hymn');
		expect(pushable(item)).toBe(true);
		const w = JSON.stringify(messageFor([item], 1));
		expect(w).toContain('1 changed');
		expect(w).not.toContain('secret');
		expect(w).not.toContain('Pat');
	});
});
