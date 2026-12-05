// Size caps on the file readers and the machine endpoints: a small file or request that would
// grow huge once unpacked or read is refused early, without holding the whole thing in memory.
// Every file here is a generated placeholder (zeros or filler words), never a real document.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deflateRawSync, deflateSync } from 'node:zlib';
import { readDocx } from './docx';
import { readPdfLines } from './pdf-text';
import { stripMp4, hasLocation } from './strip-location';
import { fakeMp4 } from './mp4.testutil';
import { mp4Info } from './media-video';
import { handleHook } from './sync';
import { handleWorshipUpload } from './worship-docs';
import { readReportBody } from './csp-report';
import { mediaResponse, PUBLIC_MEDIA_CACHE } from './media-serve';
import { POST as cspPost } from '../../routes/csp-report/+server';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/** Count every byte any DecompressionStream hands on while `run` runs. */
async function inflatedDuring(run: () => Promise<unknown>): Promise<number> {
	const Real = globalThis.DecompressionStream;
	let total = 0;
	class Counting {
		readable: ReadableStream<Uint8Array>;
		writable: WritableStream<BufferSource>;
		constructor(format: CompressionFormat) {
			const d = new Real(format);
			this.writable = d.writable;
			this.readable = d.readable.pipeThrough(
				new TransformStream<Uint8Array, Uint8Array>({
					transform(chunk, ctl) {
						total += chunk.length;
						ctl.enqueue(chunk);
					}
				})
			);
		}
	}
	vi.stubGlobal('DecompressionStream', Counting);
	await run();
	return total;
}

/** A request body that counts how much of it was pulled, in 64 KB chunks, up to `size`. */
function countingBody(size: number) {
	const seen = { pulled: 0 };
	const stream = new ReadableStream<Uint8Array>(
		{
			pull(ctl) {
				if (seen.pulled >= size) return ctl.close();
				const n = Math.min(65_536, size - seen.pulled);
				seen.pulled += n;
				ctl.enqueue(new Uint8Array(n).fill(0x20));
			}
		},
		{ highWaterMark: 0 }
	);
	return { stream, seen };
}

/** A stand-in request with any headers (content-length included) and a counted body. */
function fakeRequest(headers: Record<string, string>, size: number) {
	const { stream, seen } = countingBody(size);
	const req = new Request('https://hub.test/x', {
		method: 'POST',
		body: stream,
		headers,
		duplex: 'half'
	} as RequestInit);
	// Node's Request drops content-length; a Worker gets the sender's. Put it back for the test.
	const h = new Headers(headers);
	return {
		req: new Proxy(req, {
			get: (t, k) => {
				if (k === 'headers') return h;
				const v = Reflect.get(t, k);
				return typeof v === 'function' ? v.bind(t) : v;
			}
		}),
		seen
	};
}

// ---------- Word files ----------

function zipOne(name: string, raw: Uint8Array, data: Uint8Array): Uint8Array {
	const n = Buffer.from(name);
	const lh = Buffer.alloc(30);
	lh.writeUInt32LE(0x04034b50, 0);
	lh.writeUInt16LE(8, 8);
	lh.writeUInt32LE(data.length, 18);
	lh.writeUInt32LE(raw.length, 22);
	lh.writeUInt16LE(n.length, 26);
	const ch = Buffer.alloc(46);
	ch.writeUInt32LE(0x02014b50, 0);
	ch.writeUInt16LE(8, 10);
	ch.writeUInt32LE(data.length, 20);
	ch.writeUInt32LE(raw.length, 24);
	ch.writeUInt16LE(n.length, 28);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(1, 8);
	end.writeUInt16LE(1, 10);
	end.writeUInt32LE(46 + n.length, 12);
	end.writeUInt32LE(30 + n.length + data.length, 16);
	return new Uint8Array(Buffer.concat([lh, n, data, ch, n, end]));
}

describe('readDocx', () => {
	it('stops unpacking a document that grows past the cap, and refuses it', async () => {
		const raw = new Uint8Array(40_000_000); // 40 MB of zeros packs to about 40 KB
		const bomb = zipOne('word/document.xml', raw, deflateRawSync(raw));
		expect(bomb.length).toBeLessThan(100_000);
		let out: unknown = 'unset';
		const inflated = await inflatedDuring(async () => (out = await readDocx(bomb)));
		expect(out).toBeNull();
		expect(inflated).toBeLessThan(10_000_000);
	});
});

// ---------- PDF files ----------

/** A one-page PDF with the given content stream and font (both written as given). */
function rawPdf(content: Buffer, fontExtra = '', extraObjs: [string, Buffer?][] = []): Uint8Array {
	const objs: [string, Buffer?][] = [
		['<</Type /Catalog /Pages 2 0 R>>'],
		['<</Type /Pages /Kids [3 0 R] /Count 1>>'],
		[
			'<</Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources <</Font <</F1 5 0 R>>>> /Contents 4 0 R>>'
		],
		[`<</Length ${content.length} /Filter /FlateDecode>>`, content],
		[`<</Type /Font /Subtype /Type0 ${fontExtra}>>`],
		...extraObjs
	];
	const parts: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')];
	objs.forEach(([dict, stream], i) => {
		parts.push(Buffer.from(`${i + 1} 0 obj\n${dict}\n`, 'latin1'));
		if (stream) parts.push(Buffer.from('stream\n'), stream, Buffer.from('\nendstream\n'));
		parts.push(Buffer.from('endobj\n'));
	});
	parts.push(Buffer.from('trailer\n<</Root 1 0 R>>\n%%EOF\n'));
	return new Uint8Array(Buffer.concat(parts));
}

describe('readPdfLines', () => {
	it('stops unpacking streams that grow past the cap, and refuses the file', async () => {
		const page = deflateSync(Buffer.from('BT /F1 12 Tf (Hi) Tj ET\n'));
		const bomb = deflateSync(Buffer.alloc(6_000_000)); // 6 MB of zeros, about 6 KB packed
		const file = rawPdf(page, '/ToUnicode 6 0 R', [
			[`<</Length ${bomb.length} /Filter /FlateDecode>>`, bomb]
		]);
		let out: unknown = 'unset';
		const inflated = await inflatedDuring(
			async () => (out = await readPdfLines(file, { inflated: 1_000_000 }))
		);
		expect(out).toBeNull();
		expect(inflated).toBeLessThan(2_000_000);
	});

	it('refuses a ToUnicode map that asks for millions of entries', async () => {
		const ranges = Array.from(
			{ length: 30 },
			(_, i) =>
				`<${(i + 1).toString(16).padStart(4, '0')}0000> <${(i + 1).toString(16).padStart(4, '0')}ffff> <0041>`
		);
		const cmap = [
			'begincmap',
			'1 begincodespacerange <00000000> <FFFFFFFF> endcodespacerange',
			`${ranges.length} beginbfrange`,
			...ranges,
			'endbfrange endcmap'
		].join('\n');
		const page = deflateSync(Buffer.from('BT /F1 12 Tf <0041> Tj ET\n'));
		const map = deflateSync(Buffer.from(cmap, 'latin1'));
		const file = rawPdf(page, '/ToUnicode 6 0 R', [
			[`<</Length ${map.length} /Filter /FlateDecode>>`, map]
		]);
		const set = vi.spyOn(Map.prototype, 'set');
		expect(await readPdfLines(file)).toBeNull();
		// 30 ranges of 65,536 codes would be almost two million entries.
		expect(set.mock.calls.length).toBeLessThan(300_000);
	});
});

// ---------- MP4 telemetry ----------

describe('stripMp4', () => {
	it('drops a timed-metadata (GPS telemetry) track and blanks its samples, and the video still reads', () => {
		const file = fakeMp4({ telemetry: 'FAKEGPS 0.5000N 0.2500W' });
		const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s, 'latin1'));
		expect(has(file, 'FAKEGPS')).toBe(true);
		expect(hasLocation('video/mp4', file)).toBe(true);
		const { bytes, changed } = stripMp4(file);
		expect(changed).toBe(true);
		expect(bytes.length).toBe(file.length);
		expect(has(bytes, 'FAKEGPS')).toBe(false);
		expect(has(bytes, 'gpmd')).toBe(false);
		expect(mp4Info(bytes)).toMatchObject({ width: 1920, height: 1080 });
		expect(hasLocation('video/mp4', bytes)).toBe(false);
	});

	it('keeps sound and picture tracks untouched', () => {
		const file = fakeMp4({ sound: true });
		expect(stripMp4(file).changed).toBe(false);
	});
});

// ---------- machine endpoints ----------

describe('/api/hook', () => {
	const env = { SHEET_SECRET: 'x'.repeat(64) } as Parameters<typeof handleHook>[0];

	it('refuses a body declared too large without reading it', async () => {
		const { req, seen } = fakeRequest(
			{ 'content-type': 'application/json', 'content-length': '50000000' },
			1_000_000
		);
		const r = await handleHook(env, req, () => {});
		expect(r.status).toBe(413);
		expect(seen.pulled).toBe(0);
	});

	it('stops reading an undeclared body at the cap', async () => {
		const { req, seen } = fakeRequest({ 'content-type': 'application/json' }, 1_000_000);
		const r = await handleHook(env, req, () => {});
		expect(r.status).toBe(413);
		expect(seen.pulled).toBeLessThan(200_000);
	});

	it('gives the same refusal whatever was wrong', async () => {
		const send = (body: string) =>
			handleHook(env, new Request('https://hub.test/api/hook', { method: 'POST', body }), () => {});
		const malformed = await send('{}');
		const badSig = await send(
			JSON.stringify({ ts: String(Date.now()), payload: '{}', sig: 'a'.repeat(64) })
		);
		const stale = await send(JSON.stringify({ ts: '1', payload: '{}', sig: 'a'.repeat(64) }));
		expect([malformed.status, badSig.status, stale.status]).toEqual([401, 401, 401]);
		const words = new Set([await malformed.text(), await badSig.text(), await stale.text()]);
		expect(words.size).toBe(1);
	});
});

describe('/api/worship-docs', () => {
	it('refuses a body declared too large without reading it', async () => {
		const { req, seen } = fakeRequest(
			{ 'content-type': 'application/json', 'content-length': '90000000' },
			1_000_000
		);
		const r = await handleWorshipUpload(
			{ DB: {} as D1Database, MEDIA: {} as R2Bucket, SHEET_SECRET: 'x'.repeat(64) },
			req
		);
		expect(r.status).toBe(413);
		expect(seen.pulled).toBe(0);
	});
});

describe('/csp-report', () => {
	it('stops reading an undeclared body at the cap', async () => {
		const { req, seen } = fakeRequest({ 'content-type': 'application/csp-report' }, 2_000_000);
		expect(await readReportBody(req)).toBeNull();
		expect(seen.pulled).toBeLessThan(200_000);
	});

	it('logs only so many reports a minute from one sender', async () => {
		const log = vi.spyOn(console, 'log').mockImplementation(() => {});
		const report = JSON.stringify(
			Array.from({ length: 20 }, () => ({
				type: 'csp-violation',
				body: { effectiveDirective: 'img-src', blockedURL: 'https://x.test/a.png' }
			}))
		);
		for (let i = 0; i < 100; i++) {
			const request = new Request('https://hub.test/csp-report', {
				method: 'POST',
				headers: { 'content-type': 'application/reports+json', 'cf-connecting-ip': '192.0.2.1' },
				body: report
			});
			const r = await cspPost({ request } as Parameters<typeof cspPost>[0]);
			expect(r.status).toBe(204);
		}
		expect(log.mock.calls.length).toBeGreaterThan(0);
		expect(log.mock.calls.length).toBeLessThanOrEqual(200);
	});
});

// ---------- public media ----------

describe('public media caching', () => {
	const file = new Uint8Array(50);
	const r2 = {
		async head() {
			return { size: file.length, httpEtag: '"abc"', httpMetadata: { contentType: 'image/jpeg' } };
		},
		async get() {
			return { body: new Blob([file]).stream() };
		}
	} as unknown as R2Bucket;

	it('keeps a released picture for a day and then checks again, not for a year', () => {
		expect(PUBLIC_MEDIA_CACHE).not.toMatch(/immutable/);
		const age = Number(/max-age=(\d+)/.exec(PUBLIC_MEDIA_CACHE)?.[1]);
		expect(age).toBeLessThanOrEqual(86_400);
	});

	it('answers a matching ETag with 304 and no body', async () => {
		const r = (await mediaResponse(r2, 'k', {
			range: null,
			type: 'image/jpeg',
			cache: PUBLIC_MEDIA_CACHE,
			ifNoneMatch: '"abc"'
		}))!;
		expect(r.status).toBe(304);
		expect(r.headers.get('etag')).toBe('"abc"');
		expect(r.headers.get('cache-control')).toBe(PUBLIC_MEDIA_CACHE);
	});
});
