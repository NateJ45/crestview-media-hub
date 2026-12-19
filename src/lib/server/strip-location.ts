// Take location out of a library file before it is stored (docs/REFERENCE.md "Media library", "Location
// is taken out"). Phones write GPS into photos and videos; the library never keeps it. Pure and
// dependency free, so it runs on Workers and is tested on its own (strip-location.spec.ts).
//
//   - JPEG: the GPS block is cut out of the Exif data (orientation and the rest stay); XMP
//     (APP1) and IPTC (APP13) segments, which can repeat a place, are dropped whole. Exif that
//     cannot be read safely is dropped whole too.
//   - PNG: eXIf and the text chunks (tEXt, zTXt, iTXt, where XMP lives) are dropped.
//   - WebP: the EXIF and XMP chunks are dropped and the VP8X flags cleared.
//   - GIF: comment blocks and application blocks other than the loop count (XMP) are dropped.
//   - MP4: location boxes (©xyz, loci), metadata boxes (meta) and XMP uuid boxes inside the
//     movie are turned into `free` boxes of the same size and zeroed, so no offset moves. Any
//     track that is not picture or sound (GPS telemetry from action cameras and drones) is
//     freed the same way and its samples in mdat are zeroed in place.
//   - Recordings: an M4A is an MP4, and its whole user data box goes too (a voice memo is named
//     after the place it was made). MP3 and AAC lose their ID3 and APE tags, WAV keeps only its
//     format and sound. Done in place: a recording is large and a Worker has little memory.
//
// Every format the library accepts is handled, so nothing is refused for location.

export interface Stripped {
	bytes: Uint8Array;
	/** Something was taken out. */
	changed: boolean;
}

const ascii = (b: Uint8Array, at: number, n: number) =>
	String.fromCharCode(...b.subarray(at, Math.min(b.length, at + n)));

function concat(parts: Uint8Array[]): Uint8Array {
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

// ---------- JPEG ----------

const EXIF_HEAD = 'Exif\0\0';
const XMP_HEADS = ['http://ns.adobe.com/xap/1.0/\0', 'http://ns.adobe.com/xmp/extension/\0'];
/** Bytes per value for each TIFF type (1 BYTE ... 12 DOUBLE). */
const TIFF_SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
const GPS_TAG = 0x8825;

/**
 * Cut the GPS block out of a TIFF (the Exif payload after "Exif\0\0"), in place. Returns
 * 'none' when there was no GPS, 'cut' when it was cut, 'bad' when the data cannot be trusted.
 */
function cutGps(t: Uint8Array): 'none' | 'cut' | 'bad' {
	if (t.length < 8) return 'bad';
	const order = ascii(t, 0, 2);
	if (order !== 'II' && order !== 'MM') return 'bad';
	const le = order === 'II';
	const v = new DataView(t.buffer, t.byteOffset, t.byteLength);
	const u16 = (at: number) => v.getUint16(at, le);
	const u32 = (at: number) => v.getUint32(at, le);
	const ifd0 = u32(4);
	if (ifd0 + 2 > t.length) return 'bad';
	const n = u16(ifd0);
	const end = ifd0 + 2 + n * 12;
	if (end + 4 > t.length) return 'bad';
	let found = -1;
	for (let i = 0; i < n; i++) if (u16(ifd0 + 2 + i * 12) === GPS_TAG) found = i;
	if (found < 0) return 'none';
	const gps = u32(ifd0 + 2 + found * 12 + 8);
	// Zero the GPS block itself: its entries and any values stored outside them.
	if (gps + 2 <= t.length) {
		const m = u16(gps);
		const gEnd = gps + 2 + m * 12 + 4;
		if (gEnd > t.length) return 'bad';
		for (let i = 0; i < m; i++) {
			const e = gps + 2 + i * 12;
			const size = (TIFF_SIZE[u16(e + 2)] ?? 1) * u32(e + 4);
			if (size > 4) {
				const at = u32(e + 8);
				if (at + size > t.length) return 'bad';
				t.fill(0, at, at + size);
			}
		}
		t.fill(0, gps, gEnd);
	} else return 'bad';
	// Take the pointer out of IFD0: later entries move up one, the count drops by one, and
	// the next-IFD offset follows them. The freed 12 bytes at the end are zeroed.
	const next = u32(end);
	t.copyWithin(ifd0 + 2 + found * 12, ifd0 + 2 + (found + 1) * 12, end);
	v.setUint16(ifd0, n - 1, le);
	v.setUint32(end - 12, next, le);
	t.fill(0, end - 8, end + 4);
	return 'cut';
}

export function stripJpeg(b: Uint8Array): Stripped {
	if (b[0] !== 0xff || b[1] !== 0xd8) return { bytes: b, changed: false };
	const parts: Uint8Array[] = [b.subarray(0, 2)];
	let at = 2;
	let changed = false;
	while (at + 4 <= b.length) {
		if (b[at] !== 0xff) break; // not a marker: keep the rest as it is
		const marker = b[at + 1];
		if (marker === 0xff) {
			parts.push(b.subarray(at, at + 1));
			at += 1;
			continue;
		}
		if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
			parts.push(b.subarray(at, at + 2));
			at += 2;
			continue;
		}
		if (marker === 0xd9 || marker === 0xda) break; // end, or the picture data starts
		const len = (b[at + 2] << 8) | b[at + 3];
		const segEnd = at + 2 + len;
		const app1 = marker === 0xe1;
		const app13 = marker === 0xed;
		if (len < 2 || segEnd > b.length) {
			// A segment that runs off the end: drop it if it could carry metadata.
			if (app1 || app13) {
				changed = true;
				at = b.length;
			}
			break;
		}
		const seg = b.subarray(at, segEnd);
		if (app13) {
			changed = true;
		} else if (app1 && XMP_HEADS.some((h) => ascii(b, at + 4, h.length) === h)) {
			changed = true;
		} else if (app1 && ascii(b, at + 4, 6) === EXIF_HEAD) {
			const copy = seg.slice();
			const r = cutGps(copy.subarray(10));
			if (r === 'none') parts.push(seg);
			else {
				changed = true;
				if (r === 'cut') parts.push(copy); // 'bad': the whole Exif segment goes
			}
		} else {
			parts.push(seg);
		}
		at = segEnd;
	}
	if (!changed) return { bytes: b, changed: false };
	parts.push(b.subarray(at));
	return { bytes: concat(parts), changed: true };
}

// ---------- PNG ----------

const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt']);

export function stripPng(b: Uint8Array): Stripped {
	if (b.length < 8 || b[0] !== 0x89 || ascii(b, 1, 3) !== 'PNG')
		return { bytes: b, changed: false };
	const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
	const parts: Uint8Array[] = [b.subarray(0, 8)];
	let at = 8;
	let changed = false;
	while (at + 8 <= b.length) {
		const len = v.getUint32(at);
		const type = ascii(b, at + 4, 4);
		const end = at + 12 + len;
		if (end > b.length) {
			if (PNG_DROP.has(type)) {
				changed = true;
				at = b.length;
			}
			break;
		}
		if (PNG_DROP.has(type)) changed = true;
		else parts.push(b.subarray(at, end));
		at = end;
		if (type === 'IEND') break;
	}
	if (!changed) return { bytes: b, changed: false };
	parts.push(b.subarray(at));
	return { bytes: concat(parts), changed: true };
}

// ---------- WebP ----------

export function stripWebp(b: Uint8Array): Stripped {
	if (b.length < 12 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP')
		return { bytes: b, changed: false };
	const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
	const parts: Uint8Array[] = [];
	let at = 12;
	let changed = false;
	while (at + 8 <= b.length) {
		const type = ascii(b, at, 4);
		const len = v.getUint32(at + 4, true);
		const end = Math.min(b.length, at + 8 + len + (len & 1));
		if (type === 'EXIF' || type === 'XMP ') changed = true;
		else parts.push(b.slice(at, end));
		at = end;
	}
	if (!changed) return { bytes: b, changed: false };
	if (at < b.length) parts.push(b.slice(at));
	// VP8X says which extra chunks follow: clear the Exif (0x08) and XMP (0x04) flags.
	for (const p of parts) if (ascii(p, 0, 4) === 'VP8X' && p.length > 8) p[8] &= ~(0x08 | 0x04);
	const body = concat(parts);
	const out = new Uint8Array(12 + body.length);
	out.set(b.subarray(0, 12));
	out.set(body, 12);
	new DataView(out.buffer).setUint32(4, out.length - 8, true);
	return { bytes: out, changed: true };
}

// ---------- MP4 ----------

/** Boxes that may hold a place, freed wherever they sit inside the movie. */
const MP4_FREE = new Set(['©xyz', 'loci', 'meta', 'GPMF']);
/** Containers to look inside. */
const MP4_INTO = new Set(['moov', 'trak', 'udta']);
/**
 * The only tracks a library video keeps: picture and sound. Any other track (timed metadata
 * such as an action camera's or drone's GPS telemetry, 'gpmd' or 'camm', timecode, subtitles)
 * is freed and its samples in mdat are zeroed, so players still find every offset they need.
 */
const MP4_KEEP_TRACKS = new Set(['vide', 'soun']);
/** Adobe's XMP uuid box. */
const XMP_UUID = 'be7acfcb97a942e89c71999491e3afac';
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

interface Mp4Box {
	at: number;
	type: string;
	head: number;
	size: number;
}

/** The boxes from `from` to `to`, stopping at the first one that does not fit. */
function* mp4Boxes(b: Uint8Array, from: number, to: number): Generator<Mp4Box> {
	const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
	let at = from;
	while (at + 8 <= to) {
		let size = v.getUint32(at);
		const type = String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]);
		let head = 8;
		if (size === 1) {
			if (at + 16 > to) return;
			size = Number(v.getBigUint64(at + 8));
			head = 16;
		} else if (size === 0) size = to - at;
		if (size < head || at + size > to) return;
		yield { at, type, head, size };
		at += size;
	}
}

/** The first box of a type found by following `path` down from inside `box`. */
function mp4Find(b: Uint8Array, box: Mp4Box, ...path: string[]): Mp4Box | null {
	let cur: Mp4Box | null = box;
	for (const type of path) {
		let next: Mp4Box | null = null;
		for (const c of mp4Boxes(b, cur.at + cur.head, cur.at + cur.size))
			if (c.type === type) {
				next = c;
				break;
			}
		if (!next) return null;
		cur = next;
	}
	return cur;
}

/** A track's handler ('vide', 'soun', 'meta'...), or null when it has none. */
function trackHandler(b: Uint8Array, trak: Mp4Box): string | null {
	const h = mp4Find(b, trak, 'mdia', 'hdlr');
	const p = h ? h.at + h.head + 8 : 0; // version and flags, pre_defined, then the handler type
	return h && p + 4 <= h.at + h.size ? String.fromCharCode(...b.subarray(p, p + 4)) : null;
}

/**
 * Zero a track's samples where they sit in mdat (from its stsz, stsc and stco or co64 tables).
 * Only bytes inside an mdat payload are touched, and nothing moves.
 */
function zeroSamples(b: Uint8Array, trak: Mp4Box, mdats: [number, number][]): void {
	const stbl = mp4Find(b, trak, 'mdia', 'minf', 'stbl');
	if (!stbl) return;
	const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
	const stsz = mp4Find(b, stbl, 'stsz');
	const stsc = mp4Find(b, stbl, 'stsc');
	const stco = mp4Find(b, stbl, 'stco') ?? mp4Find(b, stbl, 'co64');
	if (!stsz || !stsc || !stco) return;
	const end = (x: Mp4Box) => x.at + x.size;
	const zp = stsz.at + stsz.head;
	if (zp + 12 > end(stsz)) return;
	const fixed = v.getUint32(zp + 4);
	let left = v.getUint32(zp + 8);
	if (!fixed) left = Math.min(left, Math.floor((end(stsz) - zp - 12) / 4));
	const cp = stsc.at + stsc.head;
	if (cp + 8 > end(stsc)) return;
	const runs = Math.min(v.getUint32(cp + 4), Math.floor((end(stsc) - cp - 8) / 12));
	const op = stco.at + stco.head;
	if (op + 8 > end(stco)) return;
	const wide = stco.type === 'co64';
	const chunks = Math.min(v.getUint32(op + 4), Math.floor((end(stco) - op - 8) / (wide ? 8 : 4)));
	const zero = (from: number, n: number) => {
		const m = mdats.find(([s, e]) => from >= s && from < e);
		if (m && n > 0) b.fill(0, from, Math.min(m[1], from + n));
	};
	let run = 0;
	let sample = 0;
	for (let c = 0; c < chunks && left > 0 && runs > 0; c++) {
		while (run + 1 < runs && v.getUint32(cp + 8 + (run + 1) * 12) - 1 <= c) run++;
		const take = Math.min(v.getUint32(cp + 8 + run * 12 + 4), left);
		const off = wide ? Number(v.getBigUint64(op + 8 + c * 8)) : v.getUint32(op + 8 + c * 4);
		let n = 0;
		if (fixed) n = take * fixed;
		else for (let s = 0; s < take; s++) n += v.getUint32(zp + 12 + (sample + s) * 4);
		zero(off, n);
		sample += take;
		left -= take;
	}
}

function freeBox(b: Uint8Array, x: Mp4Box): void {
	// Same size, new name: players skip `free`, and nothing after it moves.
	b.set([0x66, 0x72, 0x65, 0x65], x.at + 4);
	b.fill(0, x.at + x.head, x.at + x.size);
}

function freeBoxes(
	b: Uint8Array,
	from: number,
	to: number,
	top: boolean,
	mdats: [number, number][],
	udta = false
): boolean {
	let changed = false;
	for (const x of mp4Boxes(b, from, to)) {
		const { at, type, head, size } = x;
		const xmp = type === 'uuid' && size >= 24 && hex(b.subarray(at + 8, at + 24)) === XMP_UUID;
		if (
			(!top && MP4_FREE.has(type)) ||
			(top && type === 'meta') ||
			xmp ||
			(udta && type === 'udta')
		) {
			freeBox(b, x);
			changed = true;
		} else if (type === 'trak' && !MP4_KEEP_TRACKS.has(trackHandler(b, x) ?? '')) {
			zeroSamples(b, x, mdats);
			freeBox(b, x);
			changed = true;
		} else if (MP4_INTO.has(type)) {
			changed = freeBoxes(b, at + head, at + size, false, mdats, udta) || changed;
		}
	}
	return changed;
}

/** Where the sound and picture data sits. */
function mdatsOf(b: Uint8Array): [number, number][] {
	const out: [number, number][] = [];
	for (const x of mp4Boxes(b, 0, b.length))
		if (x.type === 'mdat') out.push([x.at + x.head, x.at + x.size]);
	return out;
}

/** The kinds of track inside an MP4 or M4A ('soun', 'vide'...). */
export function mp4Tracks(b: Uint8Array): string[] {
	const out: string[] = [];
	for (const x of mp4Boxes(b, 0, b.length))
		if (x.type === 'moov')
			for (const t of mp4Boxes(b, x.at + x.head, x.at + x.size))
				if (t.type === 'trak') out.push(trackHandler(b, t) ?? '');
	return out;
}

export function stripMp4(b: Uint8Array): Stripped {
	const copy = b.slice();
	const mdats = mdatsOf(copy);
	return freeBoxes(copy, 0, copy.length, true, mdats)
		? { bytes: copy, changed: true }
		: { bytes: b, changed: false };
}

// ---------- recordings (changed in place) ----------

export function stripM4a(b: Uint8Array): Stripped {
	return { bytes: b, changed: freeBoxes(b, 0, b.length, true, mdatsOf(b), true) };
}

/** The tags at both ends of an MP3 or AAC file: ID3v2 in front, ID3v1 and APE behind. */
export function stripTags(b: Uint8Array): Stripped {
	let from = 0;
	let to = b.length;
	while (from + 10 <= to && ascii(b, from, 3) === 'ID3') {
		const size =
			((b[from + 6] & 0x7f) << 21) |
			((b[from + 7] & 0x7f) << 14) |
			((b[from + 8] & 0x7f) << 7) |
			(b[from + 9] & 0x7f);
		from = Math.min(to, from + 10 + size + (b[from + 5] & 0x10 ? 10 : 0));
	}
	for (;;) {
		if (to - from >= 128 && ascii(b, to - 128, 3) === 'TAG') {
			to -= 128;
			continue;
		}
		if (to - from >= 32 && ascii(b, to - 32, 8) === 'APETAGEX') {
			const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
			const size = v.getUint32(to - 20, true) + (v.getUint32(to - 12, true) & 0x80000000 ? 32 : 0);
			to = Math.max(from, to - Math.max(32, size));
			continue;
		}
		break;
	}
	return { bytes: b.subarray(from, to), changed: from > 0 || to < b.length };
}

const WAV_KEEP = new Set(['fmt ', 'fact', 'data']);

/** A WAV with only its format and its sound. A recorder that never wrote the length still reads. */
export function stripWav(b: Uint8Array): Stripped {
	if (b.length < 12 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WAVE')
		return { bytes: b, changed: false };
	const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
	let at = 12;
	let out = 12;
	let changed = false;
	while (at + 8 <= b.length) {
		const type = ascii(b, at, 4);
		const said = v.getUint32(at + 4, true);
		const open = type === 'data' && (said === 0 || said === 0xffffffff);
		const size = open ? b.length - at - 8 : Math.min(said, b.length - at - 8);
		const end = Math.min(b.length, at + 8 + size + (size & 1));
		if (WAV_KEEP.has(type)) {
			if (size !== said) {
				v.setUint32(at + 4, size, true);
				changed = true;
			}
			if (out !== at) b.copyWithin(out, at, end);
			out += end - at;
		} else changed = true;
		at = end;
	}
	if (out < b.length) changed = true;
	if (changed) v.setUint32(4, out - 8, true);
	return { bytes: changed ? b.subarray(0, out) : b, changed };
}

// ---------- GIF ----------

/** What a GIF holds, read while walking its blocks. */
export interface GifFacts {
	width: number;
	height: number;
	frames: number;
	/** One loop's length in ms (each frame's delay; under 20ms counts as 100ms, as browsers draw it). */
	loopMs: number;
}

/** Application extensions a GIF keeps: the loop count blocks. Anything else (XMP) goes. */
const GIF_KEEP_APP = new Set(['NETSCAPE2.0', 'ANIMEXTS1.0']);

/**
 * Walk a GIF's blocks. Comment extensions and application extensions other than the loop count
 * (XMP lives in one, and can name a place) are dropped. Null when the file is not a GIF that
 * can be read to its end.
 */
export function walkGif(
	b: Uint8Array
): { bytes: Uint8Array; changed: boolean; facts: GifFacts } | null {
	if (b.length < 13 || !/^GIF8[79]a$/.test(ascii(b, 0, 6))) return null;
	const width = b[6] | (b[7] << 8);
	const height = b[8] | (b[9] << 8);
	let at = 13;
	if (b[10] & 0x80) at += 3 * (1 << ((b[10] & 0x07) + 1));
	const parts: Uint8Array[] = [b.subarray(0, Math.min(at, b.length))];
	let changed = false;
	let frames = 0;
	let loopMs = 0;
	let delay = 0;
	/** The end of a run of sub-blocks starting at `p`, or -1 past the end of the file. */
	const subEnd = (p: number) => {
		while (p < b.length) {
			const n = b[p];
			if (n === 0) return p + 1;
			p += n + 1;
		}
		return -1;
	};
	while (at < b.length) {
		const kind = b[at];
		if (kind === 0x3b) {
			parts.push(b.subarray(at, at + 1));
			return {
				bytes: changed ? concat(parts) : b,
				changed,
				facts: { width, height, frames, loopMs }
			};
		}
		if (kind === 0x21) {
			const label = b[at + 1];
			const end = subEnd(at + 2);
			if (end < 0) return null;
			let keep = true;
			if (label === 0xf9 && b[at + 2] >= 4) delay = (b[at + 4] | (b[at + 5] << 8)) * 10;
			if (label === 0xfe) keep = false;
			if (label === 0xff && !GIF_KEEP_APP.has(ascii(b, at + 3, Math.min(b[at + 2], 11))))
				keep = false;
			if (keep) parts.push(b.subarray(at, end));
			else changed = true;
			at = end;
			continue;
		}
		if (kind === 0x2c) {
			if (at + 10 > b.length) return null;
			let p = at + 10;
			if (b[at + 9] & 0x80) p += 3 * (1 << ((b[at + 9] & 0x07) + 1));
			const end = subEnd(p + 1);
			if (end < 0) return null;
			parts.push(b.subarray(at, end));
			frames++;
			loopMs += delay < 20 ? 100 : delay;
			delay = 0;
			at = end;
			continue;
		}
		return null;
	}
	return null;
}

/** Location (XMP, comments) out of a GIF. A GIF that cannot be read is left as it is. */
export function stripGif(b: Uint8Array): Stripped {
	const w = walkGif(b);
	return w ? { bytes: w.bytes, changed: w.changed } : { bytes: b, changed: false };
}

// ---------- one door ----------

/** Location out of a file of the given type (the type already sniffed from its bytes). */
export function stripLocation(mime: string, bytes: Uint8Array): Stripped {
	switch (mime.split(';')[0].trim().toLowerCase()) {
		case 'image/jpeg':
			return stripJpeg(bytes);
		case 'image/png':
			return stripPng(bytes);
		case 'image/webp':
			return stripWebp(bytes);
		case 'image/gif':
			return stripGif(bytes);
		case 'video/mp4':
			return stripMp4(bytes);
		case 'audio/mp4':
			return stripM4a(bytes);
		case 'audio/mpeg':
		case 'audio/aac':
			return stripTags(bytes);
		case 'audio/wav':
			return stripWav(bytes);
		default:
			return { bytes, changed: false };
	}
}

/** Does this file still carry a GPS block or a location box? For tests and the import script. */
export function hasLocation(mime: string, b: Uint8Array): boolean {
	return stripLocation(mime, b).changed;
}
