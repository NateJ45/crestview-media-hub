// A picture's size in pixels, read from the first bytes of the file (no decoding). Used when a
// picture is stored (putAsset) and by scripts/wiki-asset-sizes.mjs for the ones already in D1,
// so the reader can give every <img> a width and height and the page does not jump. Plain
// TypeScript with no imports, so Node can run it straight from the script.

export interface ImageSize {
	width: number;
	height: number;
}

const ok = (width: number, height: number): ImageSize | null =>
	Number.isInteger(width) &&
	Number.isInteger(height) &&
	width > 0 &&
	height > 0 &&
	width <= 30000 &&
	height <= 30000
		? { width, height }
		: null;

const ascii = (b: Uint8Array, from: number, to: number) =>
	String.fromCharCode(...b.subarray(from, to));
const be16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const be32 = (b: Uint8Array, i: number) =>
	((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const le16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const le24 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);

function png(b: Uint8Array) {
	if (b.length < 24 || b[0] !== 0x89 || ascii(b, 1, 4) !== 'PNG' || ascii(b, 12, 16) !== 'IHDR')
		return null;
	return ok(be32(b, 16), be32(b, 20));
}

function gif(b: Uint8Array) {
	if (b.length < 10 || ascii(b, 0, 3) !== 'GIF') return null;
	return ok(le16(b, 6), le16(b, 8));
}

function jpeg(b: Uint8Array) {
	if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
	let i = 2;
	while (i + 9 < b.length) {
		if (b[i] !== 0xff) return null;
		const m = b[i + 1];
		if (m === 0xff) {
			i++; // fill byte
			continue;
		}
		// Markers with no length: TEM, RSTn, SOI.
		if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) {
			i += 2;
			continue;
		}
		if (m === 0xd9 || m === 0xda) return null; // end, or image data before any frame header
		const len = be16(b, i + 2);
		// SOF0 to SOF15, except DHT (C4), JPG (C8) and DAC (CC).
		if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
			return ok(be16(b, i + 7), be16(b, i + 5));
		if (len < 2) return null;
		i += 2 + len;
	}
	return null;
}

function webp(b: Uint8Array) {
	if (b.length < 30 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 12) !== 'WEBP') return null;
	const kind = ascii(b, 12, 16);
	if (kind === 'VP8X') return ok(le24(b, 24) + 1, le24(b, 27) + 1);
	if (kind === 'VP8L') {
		if (b[20] !== 0x2f) return null;
		const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
		return ok((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
	}
	if (kind === 'VP8 ') {
		if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
		return ok(le16(b, 26) & 0x3fff, le16(b, 28) & 0x3fff);
	}
	return null;
}

function svg(b: Uint8Array) {
	const text = new TextDecoder().decode(b.subarray(0, 8192));
	const tag = /<svg\b[^>]*>/i.exec(text)?.[0];
	if (!tag) return null;
	const attr = (name: string) =>
		new RegExp(String.raw`\s${name}\s*=\s*["']([^"']*)["']`, 'i').exec(tag)?.[1];
	const px = (v: string | undefined) => {
		const m = v && /^\s*([\d.]+)\s*(px)?\s*$/i.exec(v);
		return m ? Math.round(Number(m[1])) : NaN;
	};
	const w = px(attr('width'));
	const h = px(attr('height'));
	if (w > 0 && h > 0) return ok(w, h);
	const vb = attr('viewBox')
		?.trim()
		.split(/[\s,]+/)
		.map(Number);
	if (vb?.length === 4 && vb[2] > 0 && vb[3] > 0) return ok(Math.round(vb[2]), Math.round(vb[3]));
	return null;
}

/** Width and height in pixels, or null when the file is not one we can read. */
export function imageSize(mime: string, bytes: Uint8Array): ImageSize | null {
	switch (mime.split(';')[0].trim().toLowerCase()) {
		case 'image/png':
			return png(bytes);
		case 'image/gif':
			return gif(bytes);
		case 'image/jpeg':
			return jpeg(bytes);
		case 'image/webp':
			return webp(bytes);
		case 'image/svg+xml':
			return svg(bytes);
		default:
			return null;
	}
}
