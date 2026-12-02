// Worship documents over the real migrations (node:sqlite) and an in-memory R2: the signed
// upload, replacing on a second send, the coordinator changes and the grouping for the pages.
// Placeholder files only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { SAMPLE_BLOCKING, SAMPLE_ORDER, docx } from './docx.testutil';
import { pdf, SAMPLE_PDF_ORDER } from './pdf.testutil';
import { sign } from './sheet';
import {
	checkImport,
	docsForSunday,
	docsSince,
	getWorshipDoc,
	handleWorshipUpload,
	importDoc,
	moveWorshipDoc,
	rereadWorshipDoc,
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

describe('the week and coordinator changes', () => {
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
