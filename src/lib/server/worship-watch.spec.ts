// The early warning over the real migrations and the fixture rota: worked out from D1 for the
// day the order page shows, rested by "Looks right", woken by a re-read, and never throwing.
// Placeholder documents only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { addDays, servicesInRange, upsertSnapshot } from './db';
import { SAMPLE_ORDER, docx } from './docx.testutil';
import { pdf, SAMPLE_PDF_ORDER } from './pdf.testutil';
import { forYou } from './for-you';
import { loadOrder } from './team-order';
import { getWorshipDoc, importDoc, rereadWorshipDoc } from './worship-docs';
import { loadOrderAlerts, markWorshipChecked } from './worship-watch';

const FROM = '2026-11-21';
const files = new Map<string, Uint8Array>();
const bucket = () =>
	({
		put: async (key: string, bytes: Uint8Array) => (files.set(key, bytes), {}),
		get: async (key: string) =>
			files.has(key) ? { arrayBuffer: async () => files.get(key)!.buffer } : null
	}) as unknown as R2Bucket;

let db: ReturnType<typeof memoryD1>;
let first: string;
/** Wednesday 1pm and Thursday 7.30pm in New York, the week of `first` (EST, UTC-5). */
let wed: Date;
let thu: Date;
beforeEach(async () => {
	db = memoryD1();
	files.clear();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	first = (await servicesInRange(db, FROM, '2027-01-31'))[0].date.slice(0, 10);
	wed = new Date(`${addDays(first, -4)}T18:00:00Z`);
	thu = new Date(`${addDays(first, -2)}T00:30:00Z`);
});

const att = (fileName: string, bytes: Uint8Array, messageId = 'm1') => ({
	messageId,
	receivedAt: wed.toISOString(),
	subject: 'Worship',
	fileName,
	data: Buffer.from(bytes).toString('base64')
});
const yymmdd = () => first.slice(2);
const types = async (now: Date) =>
	(await loadOrderAlerts(db, now)).map((a) => `${a.type}:${a.service}`);

describe('loadOrderAlerts', () => {
	it('is quiet before Thursday evening and says what is missing after it', async () => {
		expect(await types(wed)).toEqual([]);
		expect(await types(thu)).toEqual(['missing:Contemporary', 'missing:Traditional']);
		await importDoc(db, bucket(), att(`${yymmdd()} 930 ORDER OF WORSHIP.docx`, docx(SAMPLE_ORDER)));
		expect(await types(thu)).toEqual(['missing:Contemporary']);
		await importDoc(
			db,
			bucket(),
			att(`${yymmdd()} 11 AM Worship Order.pdf`, pdf(SAMPLE_PDF_ORDER))
		);
		expect(await types(thu)).toEqual([]);
	});

	it('asks for documents once, also when a special service comes next', async () => {
		const asked = async (now: Date) => {
			let n = 0;
			const counting = {
				prepare: (sql: string) => {
					if (/FROM worship_docs\s+WHERE sunday/.test(sql)) n++;
					return db.prepare(sql);
				}
			} as unknown as D1Database;
			await loadOrderAlerts(counting, now);
			return n;
		};
		// The fixture's Christmas Eve services are the next ones on Monday the 21st.
		expect(await asked(new Date('2026-12-21T17:00:00Z'))).toBe(1);
		expect(await asked(wed)).toBe(1);
	});

	it('says when an order came in and did not read, until a leader has looked', async () => {
		const r = await importDoc(
			db,
			bucket(),
			att(`${yymmdd()} 930 ORDER OF WORSHIP.docx`, docx(['Only a note, no run of service.']))
		);
		if (!r.ok) throw new Error('import failed');
		const [a] = await loadOrderAlerts(db, wed);
		expect(a).toMatchObject({ type: 'unread', service: 'Traditional', docId: r.id, day: first });

		expect(await markWorshipChecked(db, r.id, 'Sam')).toBe(true);
		expect((await getWorshipDoc(db, r.id))!.checkedBy).toBe('Sam');
		expect(await types(wed)).toEqual([]);
		const audited = db.raw.prepare(`SELECT who FROM audit WHERE action = 'worship-checked'`).all();
		expect(audited).toEqual([{ who: 'Sam' }]);

		// Reading the file again wakes it: what was looked at is gone.
		expect(await rereadWorshipDoc(db, bucket(), r.id, 'Pat')).toBe('ok');
		expect((await getWorshipDoc(db, r.id))!.checkedBy).toBeNull();
		expect(await types(wed)).toEqual(['unread:Traditional']);
		expect(await markWorshipChecked(db, 'no-such-file', 'Sam')).toBe(false);
	});

	it('says when the AI reader read it', async () => {
		const r = await importDoc(
			db,
			bucket(),
			att(`${yymmdd()} 930 ORDER OF WORSHIP.docx`, docx(SAMPLE_ORDER))
		);
		if (!r.ok) throw new Error('import failed');
		db.raw
			.prepare(`UPDATE worship_docs SET parsed = json_set(parsed, '$.readBy', 'ai') WHERE id = ?`)
			.run(r.id);
		expect(await types(wed)).toEqual(['ai:Traditional']);
	});

	it('does not count a hand upload as the email import having run', async () => {
		await importDoc(
			db,
			bucket(),
			att(`${yymmdd()} 930 ORDER OF WORSHIP.docx`, docx(SAMPLE_ORDER), 'upload-2026-11-18')
		);
		const [a] = await loadOrderAlerts(db, thu);
		expect(a.type).toBe('missing');
		expect(a.detail).toMatch(/has not brought a file in yet/);
	});

	it('never throws: a broken database gives no warning', async () => {
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await loadOrderAlerts(broken, thu)).toEqual([]);
	});
});

describe('who hears it', () => {
	const viewer = (roles: string[]) =>
		({
			rota: 'Sam',
			key: 'Sam',
			roles,
			today: addDays(first, -3),
			now: thu.toISOString()
		}) as unknown as Parameters<typeof forYou>[1];

	it('a leader gets a heads-up in the bell; a volunteer never does', async () => {
		const coord = await forYou(db, viewer(['volunteer', 'coordinator']));
		const mine = coord.items.filter((i) => i.kind === 'worship-order');
		expect(mine.map((i) => i.title).sort()).toEqual([
			expect.stringMatching(/^No Contemporary order of worship yet/),
			expect.stringMatching(/^No Traditional order of worship yet/)
		]);
		expect(mine[0]).toMatchObject({
			href: expect.stringMatching(/^\/my\/schedule\/[\d-]+\?tab=files$/),
			priority: 'heads'
		});
		const vol = await forYou(db, viewer(['volunteer']));
		expect(vol.items.some((i) => i.kind === 'worship-order')).toBe(false);
	});
});

describe('the order page', () => {
	it("carries each item's words from the stored text", async () => {
		await importDoc(db, bucket(), att(`${yymmdd()} 930 ORDER OF WORSHIP.docx`, docx(SAMPLE_ORDER)));
		const o = await loadOrder(db, 'Sam', FROM);
		const items = o.week.Traditional!.order.sections[0].items;
		expect(items.find((i) => i.title === 'Call to worship')!.words).toBe(
			'Leader: Placeholder words.\tALL: Placeholder answer.\nALL: More placeholder answer.'
		);
		// An order stored before its words were kept still shows, with no words.
		db.raw.prepare(`UPDATE worship_docs SET text = NULL`).run();
		const bare = await loadOrder(db, 'Sam', FROM);
		expect(bare.week.Traditional!.order.sections[0].items.some((i) => i.words)).toBe(false);
	});
});
