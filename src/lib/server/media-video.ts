// Videos in the media library: reading an MP4's boxes (no decoding) and answering HTTP Range
// requests. Pure functions, no bindings, so they are tested on their own (media-video.spec.ts).
//
// An MP4 is a list of boxes: 4-byte size, 4-byte type, then the body (size 1 = a 64-bit size
// follows, size 0 = to the end of the file). We read `ftyp` (must come first: that is the type
// check), `mvhd` (timescale and duration) and, for the video track (`hdlr` = 'vide'), `tkhd`
// (display width and height, 16.16 fixed point) and the first `stsd` sample entry (the codec:
// 'avc1' or 'avc3' for H.264, which every phone plays).

export interface VideoInfo {
	width: number;
	height: number;
	/** Seconds, to the millisecond. */
	duration: number;
	/** The video track's sample entry type, e.g. 'avc1'. */
	codec: string;
	/** True when `moov` comes before `mdat` ("fast start": plays before it has all loaded). */
	fastStart: boolean;
}

const H264 = new Set(['avc1', 'avc3']);
export const isH264 = (codec: string) => H264.has(codec);

const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

const typeAt = (b: Uint8Array, at: number) =>
	at + 8 <= b.length ? String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]) : '';

/** Does this look like an MP4 (an `ftyp` box first, with a plausible size)? */
export function looksLikeMp4(b: Uint8Array): boolean {
	if (b.length < 12 || typeAt(b, 0) !== 'ftyp') return false;
	const size = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(0);
	return size >= 12 && size <= Math.min(b.length, 4096);
}

type Box = { type: string; start: number; body: number; end: number };

function boxes(b: Uint8Array, from: number, to: number): Box[] {
	const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
	const out: Box[] = [];
	let at = from;
	while (at + 8 <= to) {
		let size = v.getUint32(at);
		let body = at + 8;
		if (size === 1) {
			if (at + 16 > to) break;
			const big = v.getBigUint64(at + 8);
			if (big > BigInt(to - at)) break;
			size = Number(big);
			body = at + 16;
		} else if (size === 0) size = to - at;
		if (size < body - at || at + size > to) break;
		out.push({ type: typeAt(b, at), start: at, body, end: at + size });
		at += size;
	}
	return out;
}

/**
 * Width, height, duration and codec of an MP4, or null when the boxes we need are missing or
 * do not add up. Reads the whole file in memory (the library caps videos at about 20 MB).
 */
export function mp4Info(b: Uint8Array): VideoInfo | null {
	if (!looksLikeMp4(b)) return null;
	const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
	const top = boxes(b, 0, b.length);
	const moovAt = top.findIndex((x) => x.type === 'moov');
	if (moovAt < 0) return null;
	const mdatAt = top.findIndex((x) => x.type === 'mdat');
	const moov = top[moovAt];

	let timescale = 0;
	let duration = 0;
	let track: { width: number; height: number; codec: string } | null = null;

	for (const x of boxes(b, moov.body, moov.end)) {
		if (x.type === 'mvhd' && x.body + 32 <= x.end) {
			const ver = b[x.body];
			if (ver === 1) {
				timescale = v.getUint32(x.body + 20);
				duration = Number(v.getBigUint64(x.body + 24));
			} else {
				timescale = v.getUint32(x.body + 12);
				duration = v.getUint32(x.body + 16);
			}
		}
		if (x.type === 'trak' && !track) track = videoTrack(b, v, x);
	}
	if (!track || !timescale) return null;
	const seconds = Math.round((duration / timescale) * 1000) / 1000;
	if (!Number.isFinite(seconds) || seconds <= 0) return null;
	return {
		...track,
		duration: seconds,
		fastStart: mdatAt < 0 || moovAt < mdatAt
	};
}

function videoTrack(b: Uint8Array, v: DataView, trak: Box) {
	let width = 0;
	let height = 0;
	let handler = '';
	let codec = '';
	const walk = (from: number, to: number) => {
		for (const x of boxes(b, from, to)) {
			if (x.type === 'tkhd') {
				// v0 header is 84 bytes, v1 is 96; width and height are the last 8.
				const len = b[x.body] === 1 ? 96 : 84;
				if (x.body + len <= x.end) {
					width = Math.round(v.getUint32(x.body + len - 8) / 65536);
					height = Math.round(v.getUint32(x.body + len - 4) / 65536);
				}
			} else if (x.type === 'hdlr' && x.body + 12 <= x.end) {
				handler = String.fromCharCode(...b.subarray(x.body + 8, x.body + 12));
			} else if (x.type === 'stsd' && x.body + 16 <= x.end) {
				codec = typeAt(b, x.body + 8);
			} else if (CONTAINERS.has(x.type)) walk(x.body, x.end);
		}
	};
	walk(trak.body, trak.end);
	if (handler !== 'vide' || !codec) return null;
	if (!(width > 0 && height > 0 && width <= 8192 && height <= 8192)) return null;
	return { width, height, codec };
}

/** One byte range to send: `start` to `end` inclusive. */
export type ByteRange = { start: number; end: number };

/**
 * Answer a Range header for a file of `size` bytes:
 * - null: send the whole file (no header, not `bytes=`, a malformed value, or several ranges:
 *   RFC 9110 lets a server ignore those);
 * - 'unsatisfiable': a well-formed range that starts past the end (416);
 * - a range, end clamped to the last byte.
 */
export function parseRange(
	header: string | null | undefined,
	size: number
): ByteRange | 'unsatisfiable' | null {
	if (!header) return null;
	const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
	if (!m || (m[1] === '' && m[2] === '')) return null;
	if (m[1] === '') {
		// Suffix: the last N bytes.
		const n = Number(m[2]);
		if (n === 0) return 'unsatisfiable';
		if (size === 0) return 'unsatisfiable';
		return { start: Math.max(0, size - n), end: size - 1 };
	}
	const start = Number(m[1]);
	const end = m[2] === '' ? size - 1 : Number(m[2]);
	if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
	if (start >= size) return 'unsatisfiable';
	if (end < start) return null;
	return { start, end: Math.min(end, size - 1) };
}
