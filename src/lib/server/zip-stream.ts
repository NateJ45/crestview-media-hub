// A streaming ZIP writer for gallery downloads. Store-only (no compression: the pictures are
// JPEGs already), one file at a time, so the Worker never holds more than one picture in memory.
// Each entry uses a data descriptor (flag bit 3), so its CRC and size are written after its
// bytes; there is no ZIP64, which is fine for a few hundred pictures of a few MB each.
//
// Pure apart from the stream it returns: tested by reading it back (zip-stream.spec.ts).

const enc = new TextEncoder();

let table: Uint32Array | null = null;
function crcTable(): Uint32Array {
	if (table) return table;
	table = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		table[n] = c >>> 0;
	}
	return table;
}

export function crc32(bytes: Uint8Array): number {
	const t = crcTable();
	let c = 0xffffffff;
	for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}

export type ZipEntry = { name: string; read: () => Promise<Uint8Array | null> };

/** MS-DOS date and time for a Date (the ZIP format's clock). */
function dosTime(d: Date): { time: number; date: number } {
	return {
		time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1),
		date:
			((Math.max(1980, d.getUTCFullYear()) - 1980) << 9) |
			((d.getUTCMonth() + 1) << 5) |
			d.getUTCDate()
	};
}

const u16 = (v: DataView, o: number, n: number) => v.setUint16(o, n, true);
const u32 = (v: DataView, o: number, n: number) => v.setUint32(o, n >>> 0, true);

/** A store-only zip as a stream: one picture is read per pull, so memory holds one picture at a time. No Content-Length (it is streamed). */
export function zipStream(entries: ZipEntry[], now = new Date()): ReadableStream<Uint8Array> {
	const { time, date } = dosTime(now);
	let i = 0;
	let offset = 0;
	const central: Uint8Array[] = [];
	let done = false;

	const emit = (c: ReadableStreamDefaultController<Uint8Array>, b: Uint8Array) => {
		c.enqueue(b);
		offset += b.length;
	};

	return new ReadableStream<Uint8Array>({
		async pull(controller) {
			if (done) return;
			while (i < entries.length) {
				const e = entries[i++];
				const data = await e.read();
				if (!data) continue; // a picture that is gone is skipped, never a broken zip
				const name = enc.encode(e.name);
				const crc = crc32(data);
				const start = offset;
				const head = new Uint8Array(30 + name.length);
				const hv = new DataView(head.buffer);
				u32(hv, 0, 0x04034b50);
				u16(hv, 4, 20);
				u16(hv, 6, 0x0808); // data descriptor + UTF-8 names
				u16(hv, 8, 0); // stored
				u16(hv, 10, time);
				u16(hv, 12, date);
				u32(hv, 14, 0);
				u32(hv, 18, 0);
				u32(hv, 22, 0);
				u16(hv, 26, name.length);
				u16(hv, 28, 0);
				head.set(name, 30);
				emit(controller, head);
				emit(controller, data);
				const desc = new Uint8Array(16);
				const dv = new DataView(desc.buffer);
				u32(dv, 0, 0x08074b50);
				u32(dv, 4, crc);
				u32(dv, 8, data.length);
				u32(dv, 12, data.length);
				emit(controller, desc);

				const cd = new Uint8Array(46 + name.length);
				const cv = new DataView(cd.buffer);
				u32(cv, 0, 0x02014b50);
				u16(cv, 4, 20);
				u16(cv, 6, 20);
				u16(cv, 8, 0x0808);
				u16(cv, 10, 0);
				u16(cv, 12, time);
				u16(cv, 14, date);
				u32(cv, 16, crc);
				u32(cv, 20, data.length);
				u32(cv, 24, data.length);
				u16(cv, 28, name.length);
				u32(cv, 42, start);
				cd.set(name, 46);
				central.push(cd);
				return; // one picture per pull: the stream's own backpressure paces R2 reads
			}
			const cdStart = offset;
			let cdSize = 0;
			for (const c of central) {
				emit(controller, c);
				cdSize += c.length;
			}
			const end = new Uint8Array(22);
			const ev = new DataView(end.buffer);
			u32(ev, 0, 0x06054b50);
			u16(ev, 8, central.length);
			u16(ev, 10, central.length);
			u32(ev, 12, cdSize);
			u32(ev, 16, cdStart);
			emit(controller, end);
			done = true;
			controller.close();
		}
	});
}
