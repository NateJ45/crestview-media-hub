// The planner's document as the order (docs/FEATURE-RULES.md "The document as the order"), over the
// real migrations: an emailed or uploaded file fills a date with no order, never one that has an
// order, and a newer file only offers what it says differently. Made-up documents only.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { waitingLines } from '#lib/order-from-doc.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { servicesInRange } from './db';
import { docx, SAMPLE_ORDER, type TestBlock } from './docx.testutil';
import { pdf, SAMPLE_PDF_ORDER } from './pdf.testutil';
import { seedRota } from './rota-seed.testutil';
import { getServiceOrder, serviceOrderHistory, startServiceOrder } from './service-orders';
import { applyOrderAction } from './service-page/order-actions';
import { orderEditor } from './service-page/order-editor';
import { importDoc, moveWorshipDoc } from './worship-docs';

const SUNDAY = '2026-12-06';
const EVE = '2026-12-24';
const TODAY = '2026-12-01';
const LEAD: AnyRole[] = ['worship:lead'];
type Db = ReturnType<typeof memoryD1>;

const r2 = {
	put: async () => ({}),
	get: async () => null
} as unknown as R2Bucket;

async function ready(specials = 1): Promise<Db> {
	const db = memoryD1();
	const snap = structuredClone(fixture) as Snapshot;
	if (specials === 1) snap.services = snap.services.filter((s) => s.id !== '2026-12-24#2');
	await seedRota(db, snap);
	return db;
}

/** A file as it comes by email (or the upload, which uses the same import). */
async function comes(
	db: Db,
	file: Uint8Array,
	i: { date?: string; at?: string; name?: string; id?: string } = {}
) {
	const date = i.date ?? SUNDAY;
	const at = new Date(i.at ?? '2026-12-01T18:00:00Z');
	const r = await importDoc(
		db,
		r2,
		{
			event: 'worshipDoc',
			messageId: i.id ?? `msg-${at.getTime()}`,
			receivedAt: at.toISOString(),
			subject: `Worship Documents for ${date}`,
			fileName: i.name ?? `${date.slice(2)} CRESTVIEW 930 ORDER OF WORSHIP.docx`,
			data: Buffer.from(file).toString('base64')
		},
		at
	);
	expect(r).toMatchObject({ ok: true, sunday: date });
	return (r as unknown as { id: string }).id;
}
const dated = (blocks: TestBlock[], words = 'December 6, 2026'): TestBlock[] =>
	blocks.map((b) =>
		typeof b === 'object' && 'center' in b && b.center === 'November 22, 2026'
			? { center: words }
			: b
	);
const WORD = docx(dated(SAMPLE_ORDER));
/** The same order a day later: another hymn, one line gone, one new. */
const NEWER = docx(
	dated(SAMPLE_ORDER)
		.filter((b) => typeof b !== 'string' || !b.startsWith('WELCOME VIDEO'))
		.flatMap((b): TestBlock[] =>
			typeof b !== 'string'
				? [b]
				: b.startsWith('HYMN OF RESPONSE')
					? [b.replace('We Gather For Placeholders', 'Another Made Up Hymn')]
					: b.startsWith('BLESSING')
						? ['CHILDREN MOMENT\t\t\t\t      Alex Example', b]
						: [b]
		)
);

async function at(db: Db, date = SUNDAY, service = 'Traditional') {
	const rows = await servicesInRange(db, date, date);
	const special = rows.find((r) => r.special);
	return { date, serviceId: (special ?? rows[0]).id, service: special ? 'special' : service };
}
const run = (db: Db, i: Parameters<typeof applyOrderAction>[3], now = '2026-12-02T18:00:00Z') =>
	applyOrderAction(db, LEAD, 'Pat Example', i, { today: TODAY, now: new Date(now), person: 'Pat' });
async function editor(db: Db, date = SUNDAY, service = 'Traditional') {
	const ed = await orderEditor(
		db,
		{ roles: LEAD, rota: 'Lee', person: 'Lee', acting: false },
		{ date, today: TODAY, rows: await servicesInRange(db, date, date), team: null }
	);
	return ed!.services.find((s) => s.service === service)!;
}

describe('a document fills an empty date', () => {
	it('from a Word file: a draft in its own order, with the usual headings and lengths', async () => {
		const db = await ready();
		await comes(db, WORD);
		const t = await at(db);
		const row = (await getServiceOrder(db, t.serviceId, t.service))!;
		expect(row).toMatchObject({ version: 1, source: 'document', sharedAt: null });
		expect(row.items.map((i) => i.title)).toEqual(
			expect.arrayContaining(['Placeholder Hymn Of Thanks', 'We Gather For Placeholders'])
		);
		expect(new Set(row.items.map((i) => i.section)).size).toBeGreaterThan(1);
		const [h] = await serviceOrderHistory(db, t.serviceId, t.service);
		expect(h).toMatchObject({ kind: 'fill', by: 'Hub' });
		const ed = await editor(db);
		expect(ed.order).toMatchObject({ source: 'document', sharedAt: null });
		expect(ed.file!.changes).toEqual([]);
	});

	it('from a PDF', async () => {
		const db = await ready();
		await comes(db, pdf(SAMPLE_PDF_ORDER), { name: '26-12-06 11 AM Worship Order.pdf' });
		const t = await at(db, SUNDAY, 'Contemporary');
		const row = (await getServiceOrder(db, t.serviceId, t.service))!;
		expect(row.source).toBe('document');
		expect(row.items.length).toBeGreaterThan(5);
	});

	it('for a special service, from the one document that day', async () => {
		const db = await ready();
		const eve = docx(dated(SAMPLE_ORDER, 'December 24, 2026'));
		await comes(db, eve, { date: EVE });
		const t = await at(db, EVE);
		expect((await getServiceOrder(db, t.serviceId, 'special'))?.source).toBe('document');
	});

	it('guesses nothing when two special services could be meant', async () => {
		const db = await ready(2);
		await comes(db, docx(dated(SAMPLE_ORDER, 'December 24, 2026')), { date: EVE });
		for (const r of await servicesInRange(db, EVE, EVE))
			expect(await getServiceOrder(db, r.id, 'special')).toBeNull();
		// Either can still be started from it, by a person.
		expect((await editor(db, EVE, 'special')).starts.map((s) => s.source)).toContain('document');
	});

	it('when a leader files it under the right date', async () => {
		const db = await ready();
		const id = await comes(db, WORD);
		const t = await at(db, '2026-12-13');
		expect(await getServiceOrder(db, t.serviceId, t.service)).toBeNull();
		await moveWorshipDoc(
			db,
			r2,
			id,
			{ sunday: '2026-12-13', service: 'Traditional', kind: 'order' },
			'Pat',
			new Date('2026-12-01T19:00:00Z')
		);
		expect((await getServiceOrder(db, t.serviceId, t.service))?.source).toBe('document');
	});

	it('not a date gone by', async () => {
		const db = await ready();
		await comes(db, WORD, { at: '2026-12-08T18:00:00Z' });
		const t = await at(db);
		expect(await getServiceOrder(db, t.serviceId, t.service)).toBeNull();
	});
});

describe('a date that has an order', () => {
	it('keeps every word of a draft started before this release, and offers nothing old', async () => {
		const db = await ready();
		const t = await at(db);
		// The order and document as they stood: made without any of this code's bookkeeping.
		await startServiceOrder(
			db,
			{
				...t,
				items: (await fillElsewhere()).items,
				source: 'document',
				sourceRef: 'old',
				by: 'Pat'
			},
			new Date('2026-12-01T10:00:00Z')
		);
		await db.prepare('DELETE FROM service_order_docs').run();
		const sql = readFileSync('migrations/0244_order_documents_and_alerts.sql', 'utf8');
		const insert = /INSERT INTO service_order_docs[\s\S]*?;/.exec(sql)![0];
		const before = await getServiceOrder(db, t.serviceId, t.service);
		await db.prepare(insert).run();
		await db.prepare(`UPDATE service_order_docs SET settled_at = '2026-12-01T12:00:00.000Z'`).run();
		expect(await getServiceOrder(db, t.serviceId, t.service)).toEqual(before);
		expect((await editor(db)).file?.changes ?? []).toEqual([]);
		// A newer one changes nothing by itself.
		await comes(db, NEWER, { at: '2026-12-01T18:00:00Z' });
		expect(await getServiceOrder(db, t.serviceId, t.service)).toEqual(before);
		expect((await editor(db)).file!.changes.length).toBeGreaterThan(0);
	});

	it('one put away is not filled again', async () => {
		const db = await ready();
		const t = await at(db);
		await run(db, { kind: 'start', ...t, source: 'usual' }, '2026-12-01T10:00:00Z');
		await run(db, { kind: 'restart', ...t, version: 1 }, '2026-12-01T10:05:00Z');
		await comes(db, WORD);
		expect((await getServiceOrder(db, t.serviceId, t.service))?.archivedAt).toBeTruthy();
	});

	it('offers only what the newer file changed: use one, keep one, then all', async () => {
		const db = await ready();
		await comes(db, WORD);
		const t = await at(db);
		const first = (await getServiceOrder(db, t.serviceId, t.service))!;
		// A leader's own change is never called a difference.
		const mine = first.items.map((i, n) => (n === 0 ? { ...i, title: 'Our own words' } : i));
		const saved = await run(db, { kind: 'save', ...t, version: 1, items: mine } as never);
		expect(saved.ok).toBe(true);
		await comes(db, NEWER, { at: '2026-12-02T19:00:00Z' });
		let file = (await editor(db)).file!;
		const words = file.changes.map((c) => c.words.join(' | '));
		expect(words.join('\n')).toContain('Another Made Up Hymn');
		expect(words.join('\n')).not.toContain('Our own words');
		expect(words.some((w) => w.startsWith('Removed'))).toBe(true);
		expect(words.some((w) => w.startsWith('Added'))).toBe(true);
		const hymn = file.changes.find((c) => c.words.join().includes('Another Made Up Hymn'))!;
		const gone = file.changes.find((c) => c.words[0].startsWith('Removed'))!;
		const doc = { kind: 'doc' as const, ...t, docId: file.docId };

		// An old page: nothing changes.
		expect(await run(db, { ...doc, version: 1, keys: [hymn.key], use: true })).toMatchObject({
			status: 409
		});
		const used = await run(db, { ...doc, version: 2, keys: [hymn.key], use: true });
		expect(used).toMatchObject({ ok: true, version: 3 });
		await run(db, { ...doc, version: 3, keys: [gone.key], use: false });
		file = (await editor(db)).file!;
		expect(file.changes.map((c) => c.key)).not.toContain(gone.key);
		expect(file.changes.map((c) => c.key)).not.toContain(hymn.key);
		expect(file.changes.length).toBeGreaterThan(0);
		// Pressing the same one again does nothing.
		expect(await run(db, { ...doc, version: 3, keys: [hymn.key], use: true })).toMatchObject({
			status: 409
		});
		await run(db, { ...doc, version: 3, keys: file.changes.map((c) => c.key), use: true });
		expect((await editor(db)).file!.changes).toEqual([]);
		const row = (await getServiceOrder(db, t.serviceId, t.service))!;
		const titles = row.items.filter((i) => !i.archived).map((i) => i.title);
		expect(titles).toContain('Another Made Up Hymn');
		expect(titles).toContain('Our own words');
		expect(titles.length).toBe(mine.length + 1); // One added; the removal was turned down.
		expect(row.sharedAt).toBeNull();
	});

	it('refuses a document that is not the one on the page', async () => {
		const db = await ready();
		await comes(db, WORD);
		const t = await at(db);
		await comes(db, NEWER, { at: '2026-12-02T19:00:00Z' });
		const file = (await editor(db)).file!;
		const keys = file.changes.map((c) => c.key);
		expect(
			await run(db, { kind: 'doc', ...t, docId: 'another', version: 1, keys, use: true })
		).toMatchObject({ status: 409 });
		expect((await getServiceOrder(db, t.serviceId, t.service))?.version).toBe(1);
	});

	it('is only for someone who may change the order', async () => {
		const db = await ready();
		await comes(db, WORD);
		const t = await at(db);
		for (const i of [
			{ kind: 'doc', ...t, docId: 'x', version: 1, keys: ['a'], use: true },
			{ kind: 'line', ...t, lineId: 'x', out: true }
		] as Parameters<typeof applyOrderAction>[3][])
			expect(await applyOrderAction(db, ['volunteer'], 'Lee', i, { today: TODAY })).toMatchObject({
				ok: false,
				status: 404
			});
	});
});

describe('lines that could not be placed', () => {
	it('wait in words, are left out and brought back, and stop waiting once on the order', async () => {
		const db = await ready();
		await comes(
			db,
			docx([
				...dated(SAMPLE_ORDER).slice(0, 6),
				'Placeholder note one',
				'Placeholder note two',
				'Somebody brings the lights',
				...dated(SAMPLE_ORDER).slice(6)
			])
		);
		const t = await at(db);
		const file = (await editor(db)).file!;
		expect(file.left.length).toBeGreaterThan(0);
		const [line] = file.left;
		await run(db, { kind: 'line', ...t, lineId: line.id, out: true });
		expect((await editor(db)).file!.dropped).toEqual([line.id]);
		await run(db, { kind: 'line', ...t, lineId: line.id, out: false });
		const after = await editor(db);
		expect(after.file!.dropped).toEqual([]);
		const { itemFromLeft } = await import('#lib/order-from-doc.js');
		const items = [...after.order!.items, itemFromLeft(line, 'Worship')];
		await run(db, { kind: 'save', ...t, version: 1, items } as never);
		const now = await editor(db);
		expect(waitingLines(now.file!.left, now.order!.items, []).map((l) => l.id)).not.toContain(
			line.id
		);
	});
});

/** What the hub makes of the first document, from a hub of its own. */
async function fillElsewhere() {
	const db = await ready();
	await comes(db, WORD);
	const t = await at(db);
	return (await getServiceOrder(db, t.serviceId, t.service))!;
}

describe('where each person stands, from the blocking chart', () => {
	const CHART = docx([
		{
			table: [
				['WHAT', 'WHO', 'WHERE', 'DETAILS'],
				['Blessing', 'Alex', 'Pulpit', '']
			]
		}
	]);
	const name = '261206 Crestview Blocking Chart for Traditional Worship Dec 6.docx';
	const chart = (db: Db, at: string) => comes(db, CHART, { name, at });
	const blessing = async (db: Db) => {
		const t = await at(db);
		const row = (await getServiceOrder(db, t.serviceId, t.service))!;
		return { t, row, item: row.items.find((i) => /^Blessing/.test(i.title))! };
	};

	it('is on the filled order whichever file comes first', async () => {
		for (const first of [true, false]) {
			const db = await ready();
			if (first) await chart(db, '2026-12-01T17:00:00Z');
			await comes(db, WORD);
			if (!first) {
				expect((await blessing(db)).item.where).toBeUndefined();
				await chart(db, '2026-12-01T18:00:01Z');
			}
			const { row, item } = await blessing(db);
			expect(item.where).toBe('Pulpit');
			expect(row.sharedAt).toBeNull();
			// The chart itself is never a difference to deal with.
			expect((await editor(db)).file?.changes).toEqual([]);
		}
	});

	it('changes nothing once a leader has saved or shown the order', async () => {
		const db = await ready();
		await comes(db, WORD);
		const { t, row } = await blessing(db);
		await run(db, { ...t, kind: 'share', version: row.version } as never);
		const before = (await blessing(db)).row;
		await chart(db, '2026-12-03T18:00:00Z');
		expect((await blessing(db)).row).toEqual(before);
	});

	it('stays through a save from a page left open since before, and can be cleared', async () => {
		const db = await ready();
		await chart(db, '2026-12-01T17:00:00Z');
		await comes(db, WORD);
		const { t, row } = await blessing(db);
		const old = row.items.map(({ where: _w, ...i }) => i);
		await run(db, { ...t, kind: 'save', version: row.version, items: old } as never);
		const kept = await blessing(db);
		expect(kept.item.where).toBe('Pulpit');
		const cleared = kept.row.items.map((i) => ({ ...i, where: '' }));
		await run(db, { ...t, kind: 'save', version: kept.row.version, items: cleared } as never);
		expect((await blessing(db)).item.where).toBeUndefined();
	});
});
