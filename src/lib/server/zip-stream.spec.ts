import { describe, expect, it } from 'vitest';
import { unzipEntry } from './docx';
import { crc32, zipStream } from './zip-stream';

async function collect(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
	const chunks: Uint8Array[] = [];
	const reader = stream.getReader();
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value);
	}
	const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
	let at = 0;
	for (const c of chunks) (out.set(c, at), (at += c.length));
	return out;
}

const bytes = (s: string) => new TextEncoder().encode(s);

describe('zip stream', () => {
	it('crc32 matches the standard check value', () => {
		expect(crc32(bytes('123456789'))).toBe(0xcbf43926);
	});

	it('writes a zip that reads back, in order, byte for byte', async () => {
		const zip = await collect(
			zipStream([
				{ name: 'one.jpg', read: async () => bytes('first picture') },
				{ name: 'two.jpg', read: async () => bytes('second picture, a little longer') }
			])
		);
		expect(new TextDecoder().decode((await unzipEntry(zip, 'one.jpg'))!)).toBe('first picture');
		expect(new TextDecoder().decode((await unzipEntry(zip, 'two.jpg'))!)).toBe(
			'second picture, a little longer'
		);
		expect(await unzipEntry(zip, 'three.jpg')).toBeNull();
	});

	it('skips a picture that has gone, and still closes a valid zip', async () => {
		const zip = await collect(
			zipStream([
				{ name: 'gone.jpg', read: async () => null },
				{ name: 'kept.jpg', read: async () => bytes('kept') }
			])
		);
		expect(await unzipEntry(zip, 'gone.jpg')).toBeNull();
		expect(new TextDecoder().decode((await unzipEntry(zip, 'kept.jpg'))!)).toBe('kept');
	});

	it('an empty gallery is a valid empty zip', async () => {
		const zip = await collect(zipStream([]));
		expect(zip.length).toBe(22);
	});

	it('reads one picture at a time (nothing is read before it is pulled)', async () => {
		let reads = 0;
		const stream = zipStream(
			[1, 2, 3].map((n) => ({
				name: `${n}.jpg`,
				read: async () => (reads++, bytes(`p${n}`))
			}))
		);
		const reader = stream.getReader();
		await reader.read();
		expect(reads).toBeLessThanOrEqual(2);
	});
});
