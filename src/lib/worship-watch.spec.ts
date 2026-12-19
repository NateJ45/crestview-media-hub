// The early warning's rules: what a coordinator hears about the coming day's order, and when.
import { describe, expect, it } from 'vitest';
import { adminQueue, type QueueInput } from './admin-queue';
import { KIND_META } from './notices';
import {
	alertKey,
	orderAlerts,
	orderDue,
	ORDER_WATCH,
	type WatchDoc,
	type WatchInput
} from './worship-watch';

const SUNDAY = '2026-12-06';
// New York is UTC-5 in December.
const WED = new Date('2026-12-02T20:00:00Z'); // Wednesday 3pm
const THU_5PM = new Date('2026-12-03T22:00:00Z');
const THU_6PM = new Date('2026-12-03T23:00:00Z');
const SAT = new Date('2026-12-05T15:00:00Z');
const MONDAY = new Date('2026-12-07T15:00:00Z');

const doc = (over: Partial<WatchDoc> = {}): WatchDoc => ({
	id: 'd1',
	service: 'Traditional',
	receivedAt: '2026-12-02T18:00:00Z',
	items: 12,
	unplaced: 0,
	byAi: false,
	checked: false,
	...over
});
const input = (over: Partial<WatchInput> = {}): WatchInput => ({
	now: SAT,
	day: SUNDAY,
	services: ['Traditional', 'Contemporary'],
	docs: [doc(), doc({ id: 'd2', service: 'Contemporary' })],
	lastImport: '2026-11-25T18:00:00Z',
	...over
});
const types = (i: WatchInput) => orderAlerts(i).map((a) => `${a.type}:${a.service}`);

describe('orderDue', () => {
	it('is from Thursday 6pm church time for a Sunday', () => {
		expect(orderDue(WED, SUNDAY)).toBe(false);
		expect(orderDue(THU_5PM, SUNDAY)).toBe(false);
		expect(orderDue(THU_6PM, SUNDAY)).toBe(true);
		expect(orderDue(SAT, SUNDAY)).toBe(true);
		expect(ORDER_WATCH.dueDays).toBe(3);
	});
});

describe('orderAlerts', () => {
	it('says nothing when both orders came in and read', () => {
		expect(orderAlerts(input())).toEqual([]);
	});

	it('says an order is missing only once it is due, per service that has a time', () => {
		expect(types(input({ now: WED, docs: [] }))).toEqual([]);
		expect(types(input({ now: THU_6PM, docs: [] }))).toEqual([
			'missing:Contemporary',
			'missing:Traditional'
		]);
		expect(types(input({ now: THU_6PM, docs: [doc()] }))).toEqual(['missing:Contemporary']);
		// A special day has no timed service: nothing is expected, so nothing is missing.
		expect(types(input({ now: THU_6PM, services: [], docs: [] }))).toEqual([]);
		const [a] = orderAlerts(input({ now: THU_6PM, docs: [doc()] }));
		expect(a.title).toBe('No Contemporary order of worship yet for Sunday, Dec 6');
		expect(a.detail).toMatch(/last brought a file in on Wednesday, Nov 25/);
		expect(a.docId).toBeUndefined();
		// Never imported at all reads differently, and nothing is invented.
		const [never] = orderAlerts(input({ now: THU_6PM, docs: [doc()], lastImport: null }));
		expect(never.detail).toMatch(/has not brought a file in yet/);
	});

	it('says so at once when an order came in but did not read, whatever the day', () => {
		const i = input({
			now: WED,
			docs: [doc({ items: null }), doc({ id: 'd2', service: 'Contemporary' })]
		});
		expect(types(i)).toEqual(['unread:Traditional']);
		expect(orderAlerts(i)[0].docId).toBe('d1');
	});

	it('says when it read as under four items, was read by AI, or left many lines out', () => {
		expect(types(input({ docs: [doc({ items: 3 })] }))).toEqual([
			'missing:Contemporary',
			'thin:Traditional'
		]);
		expect(orderAlerts(input({ docs: [doc({ items: 1 })] }))[1].title).toMatch(/only 1 item$/);
		expect(types(input({ now: WED, docs: [doc({ byAi: true })] }))).toEqual(['ai:Traditional']);
		expect(types(input({ now: WED, docs: [doc({ unplaced: 6 })] }))).toEqual([
			'unplaced:Traditional'
		]);
		expect(types(input({ now: WED, docs: [doc({ unplaced: 5 })] }))).toEqual([]);
	});

	it('goes by the newest file that read, as the order page does', () => {
		const old = doc({ id: 'old', receivedAt: '2026-12-01T18:00:00Z', byAi: true });
		const fresh = doc({ id: 'new', receivedAt: '2026-12-03T18:00:00Z' });
		expect(types(input({ now: WED, docs: [old, fresh] }))).toEqual([]);
		// A file that did not read does not hide one that did.
		const unread = doc({ id: 'x', receivedAt: '2026-12-04T18:00:00Z', items: null });
		expect(types(input({ now: WED, docs: [fresh, unread] }))).toEqual([]);
	});

	it('rests once a leader has looked, but a missing order cannot be rested', () => {
		expect(types(input({ now: WED, docs: [doc({ byAi: true, checked: true })] }))).toEqual([]);
		expect(types(input({ now: WED, docs: [doc({ items: null, checked: true })] }))).toEqual([]);
	});

	it('is quiet with no day coming, once the day has gone, and on bad input', () => {
		expect(orderAlerts(input({ day: null, docs: [] }))).toEqual([]);
		expect(orderAlerts(input({ now: MONDAY, docs: [] }))).toEqual([]);
		expect(orderAlerts({ now: SAT } as unknown as WatchInput)).toEqual([]);
	});

	it('still speaks on the day itself, and words nothing as a fault', () => {
		const sunday = new Date('2026-12-06T12:00:00Z');
		const all = orderAlerts(input({ now: sunday, docs: [doc({ byAi: true })] }));
		expect(all.map((a) => a.type)).toEqual(['missing', 'ai']);
		for (const a of all) expect(`${a.title} ${a.detail}`).not.toMatch(/fail|error|late|wrong|!/i);
	});

	it('gives each alert a stable key', () => {
		const [missing, ai] = orderAlerts(input({ docs: [doc({ byAi: true })] }));
		expect(alertKey(ai)).toBe('worship-order:ai:2026-12-06:Traditional:d1');
		expect(alertKey(missing)).toBe('worship-order:missing:2026-12-06:Contemporary');
	});
});

describe('where it surfaces', () => {
	const quiet: QueueInput = {
		cant: [],
		asked: 0,
		offers: [],
		weeks: [],
		enquiries: 0,
		signOffs: [],
		sync: 'ok'
	};

	it('is one "Needs you" row for this Sunday, linking to the worship documents', () => {
		const alerts = orderAlerts(input({ docs: [doc({ byAi: true })] }));
		const [one] = adminQueue({ ...quiet, orderAlerts: alerts.slice(1) });
		expect(one).toMatchObject({
			key: 'order',
			kind: 'Order',
			when: 'sunday',
			title: 'The Traditional order was read by AI',
			href: '/my/schedule/2026-12-06?tab=files'
		});
		const [two] = adminQueue({ ...quiet, orderAlerts: alerts });
		expect(two.title).toBe('2 things to check on the order of worship');
		expect(two.detail).toMatch(/^Starting with: No Contemporary order of worship yet/);
		expect(adminQueue({ ...quiet, orderAlerts: [] })).toEqual([]);
	});

	it('is a leader heads-up in the bell that is never pushed', () => {
		expect(KIND_META['worship-order']).toMatchObject({
			coordinator: true,
			priority: 'heads',
			push: false
		});
	});
});
