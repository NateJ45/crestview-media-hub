// A tiny placeholder JPEG that carries a GPS block (Exif and XMP), for the tests that prove an
// upload path drops location. The same shape as the one in strip-location.spec.ts. No real place.

const enc = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
const cat = (...p: Uint8Array[]) => {
	const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
	let at = 0;
	for (const x of p) (out.set(x, at), (at += x.length));
	return out;
};

/**
 * A tiny JPEG: SOI, an Exif APP1 whose IFD0 holds Orientation (6), a GPS pointer and Make,
 * a GPS IFD with LatitudeRef "N", Latitude 0/1, 30/1, 0/1 and area words "FAKEGPS" (both stored
 * outside the entries), then an SOF0 with the size and EOI. Big-endian ('MM').
 */
export function gpsJpeg(order: 'II' | 'MM' = 'MM'): Uint8Array {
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
