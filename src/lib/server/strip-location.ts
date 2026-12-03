// Take location out of a library file before it is stored (README "Media library", "Location
// is taken out"). Phones write GPS into photos and videos; the library never keeps it. Pure and
// dependency free, so it runs on Workers and is tested on its own (strip-location.spec.ts).
//
//   - JPEG: the GPS block is cut out of the Exif data (orientation and the rest stay); XMP
//     (APP1) and IPTC (APP13) segments, which can repeat a place, are dropped whole. Exif that
//     cannot be read safely is dropped whole too.
//   - PNG: eXIf and the text chunks (tEXt, zTXt, iTXt, where XMP lives) are dropped.
//   - WebP: the EXIF and XMP chunks are dropped and the VP8X flags cleared.
//   - MP4: location boxes (©xyz, loci), metadata boxes (meta) and XMP uuid boxes inside the
//     movie are turned into `free` boxes of the same size and zeroed, so no offset moves.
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
const MP4_FREE = new Set(['©xyz', 'loci', 'meta']);
/** Containers to look inside. */
const MP4_INTO = new Set(['moov', 'trak', 'udta']);
/** Adobe's XMP uuid box. */
const XMP_UUID = 'be7acfcb97a942e89c71999491e3afac';
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

function freeBoxes(b: Uint8Array, from: number, to: number, top: boolean): boolean {
	const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
	let at = from;
	let changed = false;
	while (at + 8 <= to) {
		let size = v.getUint32(at);
		const type = String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]);
		let head = 8;
		if (size === 1) {
			if (at + 16 > to) break;
			size = Number(v.getBigUint64(at + 8));
			head = 16;
		} else if (size === 0) size = to - at;
		if (size < head || at + size > to) break;
		const xmp = type === 'uuid' && size >= 24 && hex(b.subarray(at + 8, at + 24)) === XMP_UUID;
		if ((!top && MP4_FREE.has(type)) || (top && type === 'meta') || xmp) {
			// Same size, new name: players skip `free`, and nothing after it moves.
			b.set([0x66, 0x72, 0x65, 0x65], at + 4);
			b.fill(0, at + head, at + size);
			changed = true;
		} else if (MP4_INTO.has(type)) {
			changed = freeBoxes(b, at + head, at + size, false) || changed;
		}
		at += size;
	}
	return changed;
}

export function stripMp4(b: Uint8Array): Stripped {
	const copy = b.slice();
	return freeBoxes(copy, 0, copy.length, true)
		? { bytes: copy, changed: true }
		: { bytes: b, changed: false };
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
		case 'video/mp4':
			return stripMp4(bytes);
		default:
			return { bytes, changed: false };
	}
}

/** Does this file still carry a GPS block or a location box? For tests and the import script. */
export function hasLocation(mime: string, b: Uint8Array): boolean {
	return stripLocation(mime, b).changed;
}
