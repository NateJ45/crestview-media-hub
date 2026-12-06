// Worship documents over the real migrations (node:sqlite) and an in-memory R2: the signed
// upload, replacing on a second send, the coordinator changes and the grouping for the pages.
// Placeholder files only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { SAMPLE_BLOCKING, SAMPLE_ORDER, docx } from './docx.testutil';
import { pdf, SAMPLE_PDF_ORDER, type PdfTestLine } from './pdf.testutil';
import { sign } from './sheet';
import {
	checkImport,
	docsForSunday,
	docsSince,
	getWorshipDoc,
	handleWorshipUpload,
	importDoc,
	moveWorshipDoc,
	pageDocs,
	rereadWorshipDoc,
	rereadWorshipDocs,
	uploadWorshipDoc,
	safeFileName,
	setWorshipStatus,
	weekDocs,
	worshipKey
} from './worship-docs';

function memoryR2() {
	const store = new Map<string, { bytes: Uint8Array; type?: string }>();
	return {
		store,
		async put(key: string, bytes: Uint8Array, opts?: { httpMetadata?: { contentType?: string } }) {
			store.set(key, { bytes, type: opts?.httpMetadata?.contentType });
			return {};
		},
		async get(key: string) {
			const v = store.get(key);
			return v ? { arrayBuffer: async () => v.bytes.slice().buffer, body: v.bytes } : null;
		}
	} as unknown as R2Bucket & { store: typeof store };
}

const SECRET = 'c'.repeat(64);
const NOW = Date.UTC(2026, 10, 18, 19);
const WED = '2026-11-18T18:13:10Z';
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');
const PDF = new TextEncoder().encode('%PDF-1.4 placeholder');

let db: ReturnType<typeof memoryD1>;
let r2: ReturnType<typeof memoryR2>;
beforeEach(() => {
	db = memoryD1();
	r2 = memoryR2();
});

const att = (fileName: string, bytes: Uint8Array, extra: Record<string, unknown> = {}) => ({
	event: 'worshipDoc',
	messageId: 'msg-1',
	receivedAt: WED,
	subject: 'Worship Documents for Sunday November 22',
	fileName,
	data: b64(bytes),
	...extra
});

async function post(payload: unknown, secret = SECRET, signedAt = NOW) {
	const s = await sign(secret, JSON.stringify(payload), signedAt);
	const req = new Request('https://hub.test/api/worship-docs', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(s)
	});
	const res = await handleWorshipUpload({ DB: db, MEDIA: r2, SHEET_SECRET: SECRET }, req, NOW);
	return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe('POST /api/worship-docs', () => {
	it('stores a signed Word order with its Sunday, service and parsed items', async () => {
		const r = await post(att('26-11-22 CRESTVIEW 930 ORDER OF WORSHIP.docx', docx(SAMPLE_ORDER)));
		expect(r.status).toBe(200);
		expect(r.body).toMatchObject({
			ok: true,
			sunday: '2026-11-22',
			service: 'Traditional',
			kind: 'order',
			replaced: false,
			parsed: true
		});
		const doc = (await getWorshipDoc(db, r.body.id as string))!;
		expect(doc.parsed?.type).toBe('order');
		expect(doc.receivedAt).toBe('2026-11-18T18:13:10.000Z');
		expect(r2.store.get(worshipKey(doc.id))?.type).toMatch(/wordprocessingml/);
	});

	it('refuses an unsigned, wrongly signed or stale request and writes nothing', async () => {
		const p = att('a.pdf', PDF);
		expect((await post(p, 'd'.repeat(64))).status).toBe(401);
		expect((await post(p, SECRET, NOW - 600_000)).body.reason).toBe('expired');
		const req = new Request('https://hub.test/api/worship-docs', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ payload: JSON.stringify(p) })
		});
		const res = await handleWorshipUpload({ DB: db, MEDIA: r2, SHEET_SECRET: SECRET }, req, NOW);
		expect(res.status).toBe(401);
		expect(await docsSince(db, '2000-01-01')).toEqual([]);
		expect(r2.store.size).toBe(0);
	});

	it('refuses another event and bad files', async () => {
		expect((await post({ ...att('a.pdf', PDF), event: 'other' })).body.reason).toBe(
			'unknown_action'
		);
		expect((await post(att('run.exe', PDF))).body).toMatchObject({
			ok: false,
			message: 'fileName'
		});
		expect((await post(att('a.pdf', PDF, { data: '***' }))).body).toMatchObject({
			message: 'data'
		});
		expect((await post(att('a.pdf', PDF, { messageId: '' }))).body).toMatchObject({
			message: 'messageId'
		});
		expect(r2.store.size).toBe(0);
	});

	it('the same email and file again replaces the row (and brings it back if archived)', async () => {
		const first = await post(att('26-11-22 11 AM Worship Order.pdf', PDF));
		await setWorshipStatus(db, first.body.id as string, 'archived', 'Sam');
		const again = await post(att('26-11-22 11 AM Worship Order.pdf', PDF));
		expect(again.body).toMatchObject({
			id: first.body.id,
			replaced: true,
			service: 'Contemporary',
			parsed: false
		});
		expect((await getWorshipDoc(db, first.body.id as string))!.status).toBe('active');
		expect(await docsSince(db, '2000-01-01')).toHaveLength(1);
	});
});

describe('checkImport and safeFileName', () => {
	it('strips paths and control characters', () => {
		expect(safeFileName('..\\..\\evil/"Order"\u0007.pdf')).toBe('Order.pdf');
	});
	it('needs a date it can read', () => {
		expect(checkImport({ ...att('a.pdf', PDF), receivedAt: 'yesterday' })).toBe('receivedAt');
	});
});

describe('the week and leader changes', () => {
	async function load() {
		const o = await importDoc(
			db,
			r2,
			att('26-11-22 930 ORDER OF WORSHIP.docx', docx(SAMPLE_ORDER))
		);
		const p = await importDoc(db, r2, att('26-11-22 930 ORDER OF WORSHIP.pdf', PDF));
		const b = await importDoc(
			db,
			r2,
			att('Blocking Chart for Traditional Worship Nov 22.docx', docx(SAMPLE_BLOCKING))
		);
		const c = await importDoc(db, r2, att('26-11-22 11 AM Worship Order (3).pdf', PDF));
		if (!o.ok || !p.ok || !b.ok || !c.ok) throw new Error('import failed');
		return { o, p, b, c };
	}

	it('groups a Sunday per service, with the parsed order and blocking chart', async () => {
		const { o, b } = await load();
		const w = weekDocs(await docsForSunday(db, '2026-11-22'));
		expect(w.files.Traditional.map((d) => d.kind)).toEqual(['order', 'order', 'blocking']);
		expect(w.files.Contemporary).toHaveLength(1);
		expect(w.order.Traditional?.id).toBe(o.id);
		expect(w.order.Contemporary).toBeUndefined();
		expect(w.blocking?.id).toBe(b.id);
	});

	it('takes the Word copy over a PDF from the same email, and a newer file over an older one', () => {
		const order = { type: 'order', header: [], items: [] } as never;
		const d = (id: string, fileName: string, receivedAt: string) =>
			({
				id,
				fileName,
				receivedAt,
				status: 'active',
				service: 'Traditional',
				kind: 'order',
				parsed: order
			}) as never;
		const same = '2026-12-02T17:00:00.000Z';
		expect(
			weekDocs([d('pdf', 'a.pdf', same), d('docx', 'a.docx', same)]).order.Traditional?.id
		).toBe('docx');
		expect(
			weekDocs([d('docx', 'a.docx', same), d('pdf', 'a.pdf', same)]).order.Traditional?.id
		).toBe('docx');
		expect(
			weekDocs([d('docx', 'a.docx', same), d('pdf', 'a.pdf', '2026-12-03T10:00:00.000Z')]).order
				.Traditional?.id
		).toBe('pdf');
	});

	it('archive hides a file from the week; unarchive brings it back', async () => {
		const { o } = await load();
		expect(await setWorshipStatus(db, o.id, 'archived', 'Sam')).toBe(true);
		const w = weekDocs(await docsForSunday(db, '2026-11-22'));
		expect(w.order.Traditional).toBeUndefined();
		const doc = (await getWorshipDoc(db, o.id))!;
		expect(doc).toMatchObject({ status: 'archived', updatedBy: 'Sam' });
		await setWorshipStatus(db, o.id, 'active', 'Sam');
		expect(weekDocs(await docsForSunday(db, '2026-11-22')).order.Traditional?.id).toBe(o.id);
	});

	it('move puts a file on another Sunday or service and reads it for its new kind', async () => {
		const { b, c } = await load();
		expect(
			await moveWorshipDoc(
				db,
				r2,
				c.id,
				{ sunday: '2026-11-29', service: 'Traditional', kind: 'order' },
				'Sam'
			)
		).toBe('ok');
		expect((await getWorshipDoc(db, c.id))!).toMatchObject({
			sunday: '2026-11-29',
			service: 'Traditional'
		});
		expect(
			await moveWorshipDoc(
				db,
				r2,
				b.id,
				{ sunday: '2026-11-22', service: 'Traditional', kind: 'other' },
				'Sam'
			)
		).toBe('ok');
		expect((await getWorshipDoc(db, b.id))!.parsed).toBeNull();
		expect(
			await moveWorshipDoc(
				db,
				r2,
				b.id,
				{ sunday: 'soon', service: 'Traditional', kind: 'order' },
				'Sam'
			)
		).toBe('invalid');
		expect(
			await moveWorshipDoc(
				db,
				r2,
				b.id,
				{ sunday: '2026-11-22', service: 'Both', kind: 'order' },
				'Sam'
			)
		).toBe('invalid');
		expect(
			await moveWorshipDoc(
				db,
				r2,
				'nope',
				{ sunday: '2026-11-22', service: 'Traditional', kind: 'order' },
				'Sam'
			)
		).toBe('not_found');
	});

	it('reads the Contemporary PDF order into the week; a Traditional PDF is left to its Word copy', async () => {
		const c = await importDoc(
			db,
			r2,
			att('26-11-22 11 AM Worship Order.pdf', pdf(SAMPLE_PDF_ORDER), { messageId: 'msg-2' })
		);
		const t = await importDoc(
			db,
			r2,
			att('26-11-22 930 ORDER OF WORSHIP.pdf', pdf(SAMPLE_PDF_ORDER), { messageId: 'msg-2' })
		);
		if (!c.ok || !t.ok) throw new Error('import failed');
		expect([c.service, c.parsed]).toEqual(['Contemporary', true]);
		expect([t.service, t.parsed]).toEqual(['Traditional', false]);
		const w = weekDocs(await docsForSunday(db, '2026-11-22'));
		expect(w.order.Contemporary?.id).toBe(c.id);
		const parsed = w.order.Contemporary!.parsed;
		expect(parsed?.type === 'order' && parsed.items[1].title).toBe('First Placeholder Song');
		// Moved to Traditional by hand, the PDF is no longer read; moved back, it is again.
		await moveWorshipDoc(
			db,
			r2,
			c.id,
			{ sunday: '2026-11-22', service: 'Traditional', kind: 'order' },
			'Sam'
		);
		expect((await getWorshipDoc(db, c.id))!.parsed).toBeNull();
		await moveWorshipDoc(
			db,
			r2,
			c.id,
			{ sunday: '2026-11-22', service: 'Contemporary', kind: 'order' },
			'Sam'
		);
		expect((await getWorshipDoc(db, c.id))!.parsed?.type).toBe('order');
	});

	it('read again parses the stored file; a missing file keeps what was there', async () => {
		const { o } = await load();
		await db.prepare(`UPDATE worship_docs SET parsed = NULL WHERE id = ?`).bind(o.id).run();
		expect(await rereadWorshipDoc(db, r2, o.id, 'Sam')).toBe('ok');
		expect((await getWorshipDoc(db, o.id))!.parsed?.type).toBe('order');
		r2.store.delete(worshipKey(o.id));
		expect(await rereadWorshipDoc(db, r2, o.id, 'Sam')).toBe('missing');
		expect((await getWorshipDoc(db, o.id))!.parsed?.type).toBe('order');
	});
});

// ---------------------------------------------------------------------------------------------
// The planner's document is always on the page (2026-12-02): the full words of every file are
// kept beside the items, and the order page gets them whether or not items were read.

/** A placeholder candle liturgy: spoken parts only, no run of service in it. */
const LITURGY: PdfTestLine[] = [
	{ y: 100, size: 14, pieces: [{ x: 180, text: 'Lighting of the Advent Candle' }] },
	{ y: 140, pieces: [{ x: 72, text: 'Reader One: Placeholder words about waiting and hope.' }] },
	{
		y: 158,
		pieces: [{ x: 72, text: 'Reader Two: Placeholder words said by a child named Robin.' }]
	},
	{ y: 176, pieces: [{ x: 72, text: 'All: Placeholder answer said together.' }] }
];

/** A placeholder Contemporary order whose middle has drifted: a spoken part at the margin. */
const DRIFTED: PdfTestLine[] = [
	...SAMPLE_PDF_ORDER.slice(0, 7),
	{ y: 290, pieces: [{ x: 54, text: 'Leader: Placeholder call to worship' }] },
	{ y: 304, pieces: [{ x: 54, text: 'All: Placeholder answer' }] },
	...SAMPLE_PDF_ORDER.slice(7)
];

const SUNDAY = '2026-11-22';
const week = async () => weekDocs(await docsForSunday(db, SUNDAY));

describe('the full words of a file', () => {
	it('Word only: the items are read and every word is kept, sung words and liturgy included', async () => {
		const r = await importDoc(
			db,
			r2,
			att('26-11-22 930 ORDER OF WORSHIP.docx', docx(SAMPLE_ORDER))
		);
		expect(r).toMatchObject({ ok: true, parsed: true, text: true });
		const text = (await docsForSunday(db, SUNDAY))[0].text!;
		expect(text).toContain('WELCOME\tSam Example');
		expect(text).toContain('Words to be sung, line one');
		expect(text).toContain('Leader: Placeholder words.\tALL: Placeholder answer.');
		expect(text).toContain('REMINDER: NEXT SUNDAY will be different.');
		const docs = pageDocs(await week(), 'Traditional');
		expect(docs.map((d) => [d.kind, d.ext, !!d.text])).toEqual([['order', 'docx', true]]);
	});

	it('PDF only: a Traditional order that came without its Word copy keeps its words', async () => {
		const r = await importDoc(
			db,
			r2,
			att('26-11-22 930 ORDER OF WORSHIP.pdf', pdf(SAMPLE_PDF_ORDER, { packed: true }))
		);
		expect(r).toMatchObject({ ok: true, service: 'Traditional', text: true });
		const [d] = pageDocs(await week(), 'Traditional');
		expect(d.text).toContain('Opening Song -\tled by Worship Team, [Full Chancel]');
		expect(d.text).toContain('○ Verse 1, Chorus');
		expect(d.text).toContain('REMINDER: placeholder notice.');
	});

	it('a partly read order: the items that read are kept, the rest is in the words', async () => {
		const r = await importDoc(db, r2, att('26-11-22 11 AM Worship Order.pdf', pdf(DRIFTED)));
		expect(r).toMatchObject({ ok: true, service: 'Contemporary', parsed: true, text: true });
		const w = await week();
		const parsed = w.order.Contemporary!.parsed;
		if (parsed?.type !== 'order') throw new Error('no order');
		expect(parsed.items.map((i) => i.heading)).toEqual([
			'WELCOME VIDEO',
			'OPENING SONG',
			'OPENING SCRIPTURE & PRAYER',
			'SONGS OF WORSHIP',
			'SERMON',
			'SERMON MEDITATION',
			'BLESSING'
		]);
		expect(parsed.unplaced).toBe(2);
		expect(w.order.Contemporary!.text).toContain('Leader: Placeholder call to worship');
	});

	it('an unreadable PDF: no items and no words, so the page is given the file itself', async () => {
		const r = await importDoc(db, r2, att('26-11-22 11 AM Worship Order.pdf', PDF));
		expect(r).toMatchObject({ ok: true, parsed: false, text: false });
		const w = await week();
		expect(w.order.Contemporary).toBeUndefined();
		// Still on the page: the order page lists it, with no text, and embeds the PDF.
		expect(pageDocs(w, 'Contemporary')).toMatchObject([{ kind: 'order', ext: 'pdf', text: null }]);
	});

	it('an extra sheet: a candle liturgy is kept as words, never as an order, on both services', async () => {
		await importDoc(db, r2, att('26-11-22 11 AM Worship Order.pdf', pdf(SAMPLE_PDF_ORDER)));
		const r = await importDoc(db, r2, att('Advent Candle Lighting.pdf', pdf(LITURGY)));
		expect(r).toMatchObject({ ok: true, kind: 'other', parsed: false, text: true });
		const w = await week();
		for (const s of ['Traditional', 'Contemporary'] as const) {
			const sheet = pageDocs(w, s).find((d) => d.kind === 'other')!;
			// Shown as written, a child's first name included (Nathan, 2026-12-02: signed-in pages).
			expect(sheet.text).toContain('Reader Two: Placeholder words said by a child named Robin.');
		}
		expect(pageDocs(w, 'Contemporary').map((d) => d.kind)).toEqual(['order', 'other']);
		// A liturgy sheet wrongly filed as the order is still not a run of service.
		await moveWorshipDoc(
			db,
			r2,
			r.ok ? r.id : '',
			{ sunday: SUNDAY, service: 'Traditional', kind: 'order' },
			'Sam'
		);
		const moved = await week();
		expect(moved.order.Traditional).toBeUndefined();
		expect(pageDocs(moved, 'Traditional')[0].text).toContain('Lighting of the Advent Candle');
	});

	it('shows one copy per document: the newest, and from one email the Word copy', async () => {
		await importDoc(db, r2, att('26-11-22 930 ORDER OF WORSHIP.docx', docx(SAMPLE_ORDER)));
		await importDoc(db, r2, att('26-11-22 930 ORDER OF WORSHIP.pdf', pdf(SAMPLE_PDF_ORDER)));
		await importDoc(
			db,
			r2,
			att('Blocking Chart for Traditional Worship Nov 22.docx', docx(SAMPLE_BLOCKING))
		);
		expect(pageDocs(await week(), 'Traditional').map((d) => [d.kind, d.ext])).toEqual([
			['order', 'docx'],
			['blocking', 'docx']
		]);
		// A corrected order sent on Friday, as its own email.
		const fri = await importDoc(
			db,
			r2,
			att(
				'26-11-22 930 ORDER OF WORSHIP.docx',
				docx([...SAMPLE_ORDER, 'A LATE ADDITION\t\tPat Example']),
				{
					messageId: 'msg-friday',
					receivedAt: '2026-11-20T15:00:00Z'
				}
			)
		);
		const [order] = pageDocs(await week(), 'Traditional');
		expect(fri.ok && order.id === fri.id).toBe(true);
		expect(order.text).toContain('A LATE ADDITION');
	});

	it('read again fills in the words of a file stored before they were kept', async () => {
		const r = await importDoc(
			db,
			r2,
			att('26-11-22 11 AM Worship Order.pdf', pdf(SAMPLE_PDF_ORDER))
		);
		await db.prepare(`UPDATE worship_docs SET text = NULL, parsed = NULL`).run();
		expect(await rereadWorshipDocs(db, r2, '2026-11-01', 'Sam')).toBe(1);
		const d = await getWorshipDoc(db, r.ok ? r.id : '');
		expect(d!.parsed?.type).toBe('order');
		expect(d!.text).toContain('Placeholder Church');
		expect(d!.updatedBy).toBe('Sam');
	});
});

describe('a leader adds a file by hand', () => {
	const NOW = new Date('2026-11-19T15:00:00Z');

	it('goes through the same import: checked, read, stored, and replaced on a second go', async () => {
		const bytes = docx(SAMPLE_ORDER);
		const r = await uploadWorshipDoc(
			db,
			r2,
			{ fileName: '26-11-22 930 ORDER OF WORSHIP.docx', bytes },
			'Sam',
			NOW
		);
		expect(r).toMatchObject({
			ok: true,
			sunday: SUNDAY,
			service: 'Traditional',
			kind: 'order',
			parsed: true,
			text: true,
			replaced: false
		});
		const d = await getWorshipDoc(db, r.ok ? r.id : '');
		expect(d).toMatchObject({
			updatedBy: 'Sam',
			receivedAt: NOW.toISOString(),
			bytes: bytes.length
		});
		expect(r2.store.get(worshipKey(d!.id))?.bytes.length).toBe(bytes.length);
		const again = await uploadWorshipDoc(
			db,
			r2,
			{ fileName: '26-11-22 930 ORDER OF WORSHIP.docx', bytes },
			'Sam',
			NOW
		);
		expect(again).toMatchObject({ ok: true, replaced: true });
		const junk = new TextEncoder().encode('plain words');
		for (const fileName of ['notes.docx', 'notes.pdf', 'notes.doc'])
			expect(await uploadWorshipDoc(db, r2, { fileName, bytes: junk }, 'Sam', NOW)).toMatchObject({
				ok: false
			});
		expect(await docsSince(db, '2026-01-01')).toHaveLength(1);
	});

	it("takes the leader's own Sunday, service and kind over what the file suggests", async () => {
		const r = await uploadWorshipDoc(
			db,
			r2,
			{
				fileName: 'Sunday.pdf',
				bytes: pdf(SAMPLE_PDF_ORDER),
				sunday: '2026-12-06',
				service: 'Contemporary',
				kind: 'order'
			},
			'Sam',
			NOW
		);
		expect(r).toMatchObject({
			ok: true,
			sunday: '2026-12-06',
			service: 'Contemporary',
			kind: 'order',
			parsed: true
		});
	});

	it('refuses a bad date, service, kind, an empty file and another file type', async () => {
		const bytes = pdf(SAMPLE_PDF_ORDER);
		const up = (x: Record<string, unknown>) =>
			uploadWorshipDoc(db, r2, { fileName: 'a.pdf', bytes, ...x } as never, 'Sam', NOW);
		expect(await up({ sunday: 'next week' })).toMatchObject({ ok: false, message: 'sunday' });
		expect(await up({ service: 'Evening' })).toMatchObject({ ok: false, message: 'service' });
		expect(await up({ kind: 'poster' })).toMatchObject({ ok: false, message: 'kind' });
		expect(await up({ bytes: new Uint8Array() })).toMatchObject({ ok: false, message: 'data' });
		expect(await up({ fileName: 'a.png' })).toMatchObject({ ok: false, message: 'fileName' });
		expect(await docsSince(db, '2026-01-01')).toHaveLength(0);
	});
});

describe('which files the order page shows', () => {
	it('files a sheet named for its liturgy as another document, not an order', async () => {
		const r = await importDoc(
			db,
			r2,
			att('November 22, 2026 Advent Candle Liturgy.pdf', pdf(LITURGY))
		);
		expect(r).toMatchObject({ ok: true, kind: 'other', sunday: SUNDAY, text: true });
	});

	it('keeps a second file filed as an order on the page, and drops a copy the read one replaced', async () => {
		const old = await importDoc(
			db,
			r2,
			att('Draft order of worship.docx', docx(SAMPLE_ORDER), {
				messageId: 'msg-monday',
				receivedAt: '2026-11-16T15:00:00Z'
			})
		);
		const read = await importDoc(
			db,
			r2,
			att('26-11-22 930 ORDER OF WORSHIP.docx', docx(SAMPLE_ORDER))
		);
		// Filed as an order by its name, with no run of service in it, from the same email.
		const sheet = await importDoc(db, r2, att('Worship candle words.pdf', pdf(LITURGY)));
		if (!old.ok || !read.ok || !sheet.ok) throw new Error('import failed');
		expect(sheet.kind).toBe('order');
		expect(pageDocs(await week(), 'Traditional').map((d) => d.id)).toEqual([read.id, sheet.id]);
	});
});
