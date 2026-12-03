// Location is taken out of every library file (strip-location.ts). The files here are generated
// placeholders carrying FAKE coordinates (0.5 N, 0.25 W, in the sea): never a real photo.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { createMedia, createVideo, mediaKey, posterKey, videoKey } from './media';
import { fakeMp4 } from './mp4.testutil';
import { hasLocation, stripJpeg, stripMp4, stripPng, stripWebp } from './strip-location';

const enc = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
const cat = (...p: Uint8Array[]) => {
	const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
	let at = 0;
	for (const x of p) (out.set(x, at), (at += x.length));
	return out;
};
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s, 'latin1'));

/**
 * A tiny JPEG: SOI, an Exif APP1 whose IFD0 holds Orientation (6), a GPS pointer and Make,
 * a GPS IFD with LatitudeRef "N", Latitude 0/1, 30/1, 0/1 and area words "FAKEGPS" (both stored
 * outside the entries), then an SOF0 with the size and EOI. Big-endian ('MM').
 */
function gpsJpeg(order: 'II' | 'MM' = 'MM'): Uint8Array {
	const le = order === 'II';
	const t = new Uint8Array(160);
	const v = new DataView(t.buffer);
	t.set(enc(order));
	v.setUint16(2, 42, le);
	v.setUint32(4, 8, le);
	// IFD0 at 8: three entries.
	v.setUint16(8, 3, le);
	const entry = (at: number, tag: number, type: number, count: number, value: number) => {
		v.setUint16(at, tag, le);
		v.setUint16(at + 2, type, le);
		v.setUint32(at + 4, count, le);
		if (type === 3 && count === 1) v.setUint16(at + 8, value, le);
		else v.setUint32(at + 8, value, le);
	};
	entry(10, 0x0112, 3, 1, 6); // Orientation
	entry(22, 0x8825, 4, 1, 60); // GPS IFD pointer
	entry(34, 0x010f, 2, 4, 0); // Make "Cam\0" (inline)
	t.set(enc('Cam\0'), 42);
	v.setUint32(46, 0, le); // no next IFD
	// GPS IFD at 60: three entries (the area words point at a marker string).
	v.setUint16(60, 3, le);
	entry(62, 0x0001, 2, 2, 0); // GPSLatitudeRef "N\0" inline
	t.set(enc('N\0'), 70);
	entry(74, 0x0002, 5, 3, 104); // GPSLatitude, 24 bytes at 104
	entry(86, 0x001c, 7, 7, 128); // GPSAreaInformation "FAKEGPS" at 128
	v.setUint32(98, 0, le);
	[0, 1, 30, 1, 0, 1].forEach((n, i) => v.setUint32(104 + i * 4, n, le));
	t.set(enc('FAKEGPS'), 128);
	const app1Body = cat(enc('Exif\0\0'), t);
	const app1 = cat(new Uint8Array([0xff, 0xe1, 0, 0]), app1Body);
	new DataView(app1.buffer).setUint16(2, app1Body.length + 2);
	const xmp = cat(
		enc('http://ns.adobe.com/xap/1.0/\0'),
		enc('<exif:GPSLatitude>0,30N</exif:GPSLatitude>')
	);
	const app1x = cat(new Uint8Array([0xff, 0xe1, 0, 0]), xmp);
	new DataView(app1x.buffer).setUint16(2, xmp.length + 2);
	const sof = new Uint8Array([
		0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x10, 0x00, 0x20, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1
	]);
	return cat(new Uint8Array([0xff, 0xd8]), app1, app1x, sof, new Uint8Array([0xff, 0xd9]));
}

/** Read IFD0's tags from a stripped JPEG's Exif segment. */
function ifd0Tags(j: Uint8Array, le: boolean): number[] {
	const at = j.findIndex((x, i) => x === 0xff && j[i + 1] === 0xe1);
	const t = j.subarray(at + 10);
	const v = new DataView(t.buffer, t.byteOffset);
	const n = v.getUint16(8, le);
	return Array.from({ length: n }, (_, i) => v.getUint16(10 + i * 12, le));
}

describe('stripJpeg', () => {
	for (const order of ['MM', 'II'] as const)
		it(`cuts the GPS block and keeps orientation (${order})`, () => {
			const src = gpsJpeg(order);
			expect(has(src, 'FAKEGPS')).toBe(true);
			const { bytes, changed } = stripJpeg(src);
			expect(changed).toBe(true);
			expect(has(bytes, 'FAKEGPS')).toBe(false);
			expect(has(bytes, 'GPSLatitude')).toBe(false); // the XMP segment went
			const tags = ifd0Tags(bytes, order === 'II');
			expect(tags).toEqual([0x0112, 0x010f]); // Orientation and Make stay, GPS is gone
			expect(has(bytes, 'Cam')).toBe(true);
			expect(bytes.at(-2)).toBe(0xff);
			expect(hasLocation('image/jpeg', bytes)).toBe(false);
			// Stripping twice changes nothing more.
			expect(stripJpeg(bytes).changed).toBe(false);
		});

	it('leaves a JPEG with no location alone', () => {
		const plain = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 0x11, 8, 0, 1, 0, 1, 3, 0xff, 0xd9]);
		expect(stripJpeg(plain)).toEqual({ bytes: plain, changed: false });
	});

	it('drops Exif it cannot read safely rather than keep it', () => {
		const src = gpsJpeg();
		// Point the GPS IFD past the end.
		const at = src.findIndex((x, i) => x === 0xff && src[i + 1] === 0xe1) + 10;
		new DataView(src.buffer).setUint32(at + 22 + 8, 9999);
		const { bytes, changed } = stripJpeg(src);
		expect(changed).toBe(true);
		expect(has(bytes, 'Exif')).toBe(false);
		expect(has(bytes, 'FAKEGPS')).toBe(false);
	});
});

describe('stripPng, stripWebp, stripMp4', () => {
	it('drops eXIf and text chunks from a PNG', () => {
		const chunk = (type: string, body: Uint8Array) => {
			const c = new Uint8Array(12 + body.length);
			new DataView(c.buffer).setUint32(0, body.length);
			c.set(enc(type), 4);
			c.set(body, 8);
			return c;
		};
		const png = cat(
			new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			chunk('IHDR', new Uint8Array(13)),
			chunk('eXIf', enc('MM\0*FAKEGPS')),
			chunk('iTXt', enc('XML:com.adobe.xmp\0FAKEGPS')),
			chunk('IDAT', new Uint8Array(4)),
			chunk('IEND', new Uint8Array(0))
		);
		const { bytes, changed } = stripPng(png);
		expect(changed).toBe(true);
		expect(has(bytes, 'FAKEGPS')).toBe(false);
		expect(has(bytes, 'IHDR') && has(bytes, 'IDAT') && has(bytes, 'IEND')).toBe(true);
	});

	it('drops EXIF and XMP chunks from a WebP and fixes its sizes', () => {
		const chunk = (type: string, body: Uint8Array) => {
			const c = new Uint8Array(8 + body.length + (body.length & 1));
			c.set(enc(type));
			new DataView(c.buffer).setUint32(4, body.length, true);
			c.set(body, 8);
			return c;
		};
		const vp8x = new Uint8Array(10);
		vp8x[0] = 0x08 | 0x04;
		const body = cat(
			enc('WEBP'),
			chunk('VP8X', vp8x),
			chunk('VP8 ', new Uint8Array(10)),
			chunk('EXIF', enc('FAKEGPS')),
			chunk('XMP ', enc('FAKEGPS!'))
		);
		const webp = cat(enc('RIFF'), new Uint8Array(4), body);
		new DataView(webp.buffer).setUint32(4, webp.length - 8, true);
		const { bytes, changed } = stripWebp(webp);
		expect(changed).toBe(true);
		expect(has(bytes, 'FAKEGPS')).toBe(false);
		expect(new DataView(bytes.buffer).getUint32(4, true)).toBe(bytes.length - 8);
		expect(bytes[20] & 0x0c).toBe(0);
	});

	it('frees location and metadata boxes in an MP4 without moving anything', () => {
		const box = (type: string, ...parts: Uint8Array[]) => {
			const b = cat(new Uint8Array(8), ...parts);
			new DataView(b.buffer).setUint32(0, b.length);
			b.set(enc(type), 4);
			return b;
		};
		const base = fakeMp4();
		// Put a udta with a ©xyz box and a meta box at the end of moov.
		const udta = box('udta', box('©xyz', enc('+00.5000-000.2500/')), box('meta', enc('FAKEGPS')));
		const v = new DataView(base.buffer);
		const moovAt = v.getUint32(0); // after ftyp
		const moovLen = v.getUint32(moovAt);
		const moov = cat(base.subarray(moovAt, moovAt + moovLen), udta);
		new DataView(moov.buffer).setUint32(0, moov.length);
		const mp4 = cat(base.subarray(0, moovAt), moov, base.subarray(moovAt + moovLen));
		const { bytes, changed } = stripMp4(mp4);
		expect(changed).toBe(true);
		expect(bytes.length).toBe(mp4.length);
		expect(has(bytes, '+00.5000')).toBe(false);
		expect(has(bytes, 'FAKEGPS')).toBe(false);
		expect(has(bytes, 'mvhd')).toBe(true);
		expect(hasLocation('video/mp4', bytes)).toBe(false);
	});
});

// ---------- through the library itself ----------

function memoryR2() {
	const store = new Map<string, Uint8Array>();
	return {
		store,
		async put(key: string, bytes: Uint8Array) {
			store.set(key, bytes);
			return {};
		}
	} as unknown as R2Bucket & { store: typeof store };
}

let db: ReturnType<typeof memoryD1>;
let r2: ReturnType<typeof memoryR2>;
beforeEach(() => {
	db = memoryD1();
	r2 = memoryR2();
});

describe('every upload path stores the file without its location', () => {
	it('a picture (single or bulk: both go through createMedia)', async () => {
		for (const draft of [false, true]) {
			const r = await createMedia(
				db,
				r2,
				{
					name: `gps-${draft}.jpg`,
					files: [{ width: 32, bytes: gpsJpeg(), mime: 'image/jpeg' }],
					fields: { alt: draft ? '' : 'A placeholder' },
					draft
				},
				'Sam'
			);
			expect(r.ok).toBe(true);
			if (!r.ok) return;
			const stored = r2.store.get(mediaKey(r.media.id, 32))!;
			expect(has(stored, 'FAKEGPS')).toBe(false);
			expect(r.media.width).toBe(32);
		}
	});

	it('a video and its poster', async () => {
		const r = await createVideo(
			db,
			r2,
			{
				name: 'clip.mp4',
				file: { bytes: fakeMp4(), mime: 'video/mp4' },
				poster: { bytes: gpsJpeg(), mime: 'image/jpeg' },
				fields: { alt: 'A placeholder' }
			},
			'Sam'
		);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(has(r2.store.get(posterKey(r.media.id))!, 'FAKEGPS')).toBe(false);
		expect(r2.store.get(videoKey(r.media.id))!.length).toBeGreaterThan(0);
	});
});
