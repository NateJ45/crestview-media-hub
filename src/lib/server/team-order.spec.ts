// The day the order page is for: a coming special service must not hide Sunday's order.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { servicesInRange, upsertSnapshot } from './db';
import { loadOrder, orderDay, regularDayAfter } from './team-order';
import { SAMPLE_ORDER, docx } from './docx.testutil';
import { importDoc } from './worship-docs';

const bucket = () => ({ put: async () => ({}), get: async () => null }) as unknown as R2Bucket;
const FROM = '2026-11-21';

let db: ReturnType<typeof memoryD1>;
let first: string;
let second: string;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	const dates = [...new Set((await servicesInRange(db, FROM, '2027-01-31')).map((s) => s.date))];
	[first, second] = dates;
});

const makeSpecial = (date: string) =>
	db.raw.prepare(`UPDATE services SET special = 1, note = 'Concert' WHERE date = ?`).run(date);

const order = (date: string) =>
	importDoc(db, bucket(), {
		messageId: 'm-' + date,
		receivedAt: '2026-11-18T18:13:10Z',
		subject: 'Worship',
		fileName: `${date.slice(2)} 930 ORDER OF WORSHIP.docx`,
		data: Buffer.from(docx(SAMPLE_ORDER)).toString('base64')
	});

describe('orderDay', () => {
	it('is the next service day on a usual week', async () => {
		expect(await orderDay(db, FROM)).toBe(FROM);
		expect((await loadOrder(db, 'Sam', FROM)).date).toBe(first);
	});

	it('moves past a coming special service with no documents to the usual service after it', async () => {
		makeSpecial(first);
		await order(second);
		expect(await orderDay(db, FROM)).toBe(second);
		const o = await loadOrder(db, 'Sam', FROM);
		expect(o.date).toBe(second);
		expect(o.docs.Traditional.length).toBeGreaterThan(0);
	});

	it('stays on a special service that has its own documents', async () => {
		makeSpecial(first);
		await order(first);
		expect(await orderDay(db, FROM)).toBe(FROM);
	});

	it('stays on a special service that is today', async () => {
		makeSpecial(first);
		expect(await orderDay(db, first, first)).toBe(first);
	});

	it('stays when no usual service follows within a week', async () => {
		makeSpecial(first);
		db.raw.prepare(`DELETE FROM services WHERE date > ?`).run(first);
		expect(await orderDay(db, FROM)).toBe(FROM);
	});

	it('gives the day back when the rota is empty', async () => {
		expect(await orderDay(db, '2099-01-01')).toBe('2099-01-01');
	});
});

describe('regularDayAfter', () => {
	it('is null on a usual week', async () => {
		expect(await regularDayAfter(db, FROM)).toBeNull();
	});

	it('is the usual day after a special one, documents or not, today or not', async () => {
		makeSpecial(first);
		await order(first);
		const both = { special: first, regular: second };
		expect(await regularDayAfter(db, FROM)).toEqual(both);
		expect(await regularDayAfter(db, first)).toEqual(both);
	});

	it('is null when no usual service follows within a week', async () => {
		makeSpecial(first);
		db.raw.prepare(`DELETE FROM services WHERE date > ?`).run(first);
		expect(await regularDayAfter(db, FROM)).toBeNull();
	});
});
