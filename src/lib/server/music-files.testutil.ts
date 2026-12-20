// Test-only: tiny made-up files for the music specs. No sound, no chart, no real place or song.
// Each recording carries a placeholder place (PLACE) where a phone or a tagger would write one.

export const PLACE = 'FAKE-PLACE +00.5000+000.0000/';

const enc = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
export const cat = (...p: Uint8Array[]) => {
	const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
	let at = 0;
	for (const x of p) (out.set(x, at), (at += x.length));
	return out;
};
const u32 = (n: number, le = false) => {
	const b = new Uint8Array(4);
	new DataView(b.buffer).setUint32(0, n, le);
	return b;
};
export const says = (b: Uint8Array, s: string) =>
	Buffer.from(b.buffer, b.byteOffset, b.byteLength).includes(s);

const box = (type: string, ...parts: Uint8Array[]) => {
	const body = cat(...parts);
	return cat(u32(8 + body.length), enc(type), body);
};

/** The marker the sound itself carries, to prove stripping leaves it alone. */
export const SOUND = 'SOUND-STAYS';

/** An M4A as a phone writes a voice memo: the place is its title and a location atom. */
export function fakeM4a(handler: 'soun' | 'vide' = 'soun', brand = 'M4A '): Uint8Array {
	const hdlr = box('hdlr', new Uint8Array(8), enc(handler), new Uint8Array(12));
	const trak = box('trak', box('tkhd', new Uint8Array(84)), box('mdia', hdlr));
	const ilst = box('ilst', box('\u00a9nam', box('data', new Uint8Array(8), enc(PLACE))));
	const udta = box('udta', box('\u00a9xyz', enc(PLACE)), box('meta', new Uint8Array(4), ilst));
	return cat(
		box('ftyp', enc(brand), u32(0), enc(brand)),
		box('moov', box('mvhd', new Uint8Array(100)), trak, udta),
		box('mdat', enc(SOUND), new Uint8Array(64))
	);
}

/** An MP3: an ID3v2 tag in front and an ID3v1 tag behind, both naming the place. */
export function fakeMp3(): Uint8Array {
	const text = cat(new Uint8Array(1), enc(PLACE));
	const frame = cat(enc('TIT2'), u32(text.length), new Uint8Array(2), text);
	const v2 = cat(enc('ID3'), new Uint8Array([3, 0, 0, 0, 0, 0, frame.length]), frame);
	const v1 = new Uint8Array(128);
	v1.set(enc('TAG' + PLACE));
	return cat(v2, new Uint8Array([0xff, 0xfb, 0x90, 0x00]), enc(SOUND), new Uint8Array(60), v1);
}

/** A WAV with a LIST/INFO chunk naming the place, after its sound. */
export function fakeWav(): Uint8Array {
	const chunk = (t: string, b: Uint8Array) =>
		cat(enc(t), u32(b.length, true), b, new Uint8Array(b.length & 1));
	const body = cat(
		enc('WAVE'),
		chunk('fmt ', new Uint8Array(16)),
		chunk('data', cat(enc(SOUND), new Uint8Array(21))),
		chunk('LIST', enc(`INFOINAM${PLACE}`))
	);
	return cat(enc('RIFF'), u32(body.length, true), body);
}

export const fakePdf = () => enc('%PDF-1.4\n% a made-up page for tests\n%%EOF\n');

/** An R2 bucket in memory, with the parts `mediaResponse` reads. */
export function fakeBucket() {
	const files = new Map<string, Uint8Array>();
	const bucket = {
		async put(key: string, b: Uint8Array) {
			files.set(key, new Uint8Array(b));
		},
		async head(key: string) {
			const b = files.get(key);
			return b ? { size: b.length, httpEtag: `"${key}"` } : null;
		},
		async get(key: string, o?: { range?: { offset: number; length: number } }) {
			const b = files.get(key);
			if (!b) return null;
			const r = o?.range;
			return { body: r ? b.slice(r.offset, r.offset + r.length) : b };
		}
	} as unknown as R2Bucket;
	return { bucket, files };
}
