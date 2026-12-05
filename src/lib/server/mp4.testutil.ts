// Test-only: a tiny placeholder MP4, just the boxes the media library reads (ftyp, moov with
// mvhd and one track's tkhd, hdlr and stsd, and an mdat of zeros). It holds no picture and
// will not play: never put real footage in tests or fixtures.

const enc = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));

function box(type: string, ...parts: Uint8Array[]): Uint8Array {
	const len = 8 + parts.reduce((n, p) => n + p.length, 0);
	const out = new Uint8Array(len);
	new DataView(out.buffer).setUint32(0, len);
	out.set(enc(type), 4);
	let at = 8;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

function bytes(n: number, write?: (v: DataView, b: Uint8Array) => void): Uint8Array {
	const b = new Uint8Array(n);
	write?.(new DataView(b.buffer), b);
	return b;
}

export interface FakeMp4 {
	width?: number;
	height?: number;
	/** Seconds. */
	seconds?: number;
	codec?: string;
	/** Put mdat before moov (not "fast start"). */
	mdatFirst?: boolean;
	/** Use the 64-bit (version 1) movie header. */
	v1?: boolean;
	/** Add a sound track before the video track. */
	sound?: boolean;
	/** Bytes of mdat payload. */
	payload?: number;
	/**
	 * Add a timed-metadata track (handler 'meta', codec 'gpmd', like an action camera's GPS
	 * telemetry) whose one sample is these placeholder words, stored at the start of mdat.
	 */
	telemetry?: string;
}

function track(
	handler: string,
	codec: string,
	width: number,
	height: number,
	sample?: { offset: number; size: number }
) {
	const tkhd = bytes(84, (v) => {
		v.setUint32(76, width * 65536);
		v.setUint32(80, height * 65536);
	});
	const hdlr = bytes(25, (_v, b) => b.set(enc(handler), 8));
	const entry = box(codec, new Uint8Array(78));
	const stsd = box(
		'stsd',
		bytes(8, (v) => v.setUint32(4, 1)),
		entry
	);
	// One chunk holding one sample: stsz (its size), stsc (one sample a chunk), stco (where).
	const index = sample
		? [
				box(
					'stsz',
					bytes(12, (v) => {
						v.setUint32(4, sample.size);
						v.setUint32(8, 1);
					})
				),
				box(
					'stsc',
					bytes(20, (v) => {
						v.setUint32(4, 1);
						v.setUint32(8, 1);
						v.setUint32(12, 1);
						v.setUint32(16, 1);
					})
				),
				box(
					'stco',
					bytes(12, (v) => {
						v.setUint32(4, 1);
						v.setUint32(8, sample.offset);
					})
				)
			]
		: [];
	return box(
		'trak',
		box('tkhd', tkhd),
		box('mdia', box('hdlr', hdlr), box('minf', box('stbl', stsd, ...index)))
	);
}

export function fakeMp4(o: FakeMp4 = {}): Uint8Array {
	const { width = 1920, height = 1080, seconds = 8, codec = 'avc1' } = o;
	const timescale = 600;
	const ftyp = box(
		'ftyp',
		enc('isom'),
		bytes(4, (v) => v.setUint32(0, 512)),
		enc('isomavc1')
	);
	const mvhd = o.v1
		? bytes(112, (v, b) => {
				b[0] = 1;
				v.setUint32(20, timescale);
				v.setBigUint64(24, BigInt(seconds * timescale));
			})
		: bytes(100, (v) => {
				v.setUint32(12, timescale);
				v.setUint32(16, seconds * timescale);
			});
	const words = o.telemetry ? enc(o.telemetry) : null;
	const makeMoov = (offset: number) =>
		box(
			'moov',
			box('mvhd', mvhd),
			...(o.sound ? [track('soun', 'mp4a', 0, 0)] : []),
			track('vide', codec, width, height),
			...(words ? [track('meta', 'gpmd', 0, 0, { offset, size: words.length })] : [])
		);
	const payload = new Uint8Array(Math.max(o.payload ?? 64, words?.length ?? 0));
	if (words) payload.set(words);
	const mdat = box('mdat', payload);
	// The sample sits at the start of mdat's payload; moov's size does not depend on the offset.
	const moov = makeMoov(ftyp.length + (o.mdatFirst ? 0 : makeMoov(0).length) + 8);
	const parts = o.mdatFirst ? [ftyp, mdat, moov] : [ftyp, moov, mdat];
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

/** A minimal JPEG start (SOI, then an SOF0 with the size) for poster tests. */
export function fakeJpeg(width = 1920, height = 1080): Uint8Array {
	return bytes(21, (v, b) => {
		b.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08]);
		v.setUint16(7, height);
		v.setUint16(9, width);
		b[11] = 3;
	});
}
