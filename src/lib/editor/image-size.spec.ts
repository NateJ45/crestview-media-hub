// Picture sizes read from the file's first bytes, for every type the guides accept.
import { describe, expect, it } from 'vitest';
import { imageSize } from './image-size';

const bytes = (...parts: (number[] | string)[]) =>
	Uint8Array.from(
		parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p))
	);
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le16 = (n: number) => [n & 255, (n >> 8) & 255];
const le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];

describe('imageSize', () => {
	it('reads a PNG header', () => {
		const png = bytes(
			[0x89],
			'PNG',
			[13, 10, 26, 10],
			be32(13),
			'IHDR',
			be32(1200),
			be32(900),
			[8, 6, 0, 0, 0]
		);
		expect(imageSize('image/png', png)).toEqual({ width: 1200, height: 900 });
	});

	it('reads a GIF header', () => {
		expect(imageSize('image/gif', bytes('GIF89a', le16(320), le16(240), [0]))).toEqual({
			width: 320,
			height: 240
		});
	});

	it('finds the frame header in a JPEG after other segments', () => {
		const app0 = [0xff, 0xe0, 0, 16, ...new Array(14).fill(0)];
		const dqt = [0xff, 0xdb, 0, 4, 0, 0];
		const sof2 = [0xff, 0xc2, 0, 17, 8, 0x03, 0x84, 0x05, 0xdc, 3, ...new Array(9).fill(0)];
		const jpg = bytes([0xff, 0xd8], app0, dqt, sof2, [0xff, 0xda]);
		expect(imageSize('image/jpeg', jpg)).toEqual({ width: 1500, height: 900 });
		// Image data before any frame header: unknown, not a guess.
		expect(imageSize('image/jpeg', bytes([0xff, 0xd8], app0, [0xff, 0xda, 0, 2]))).toBeNull();
	});

	it('reads all three WebP kinds', () => {
		const head = (kind: string) => bytes('RIFF', [0, 0, 0, 0], 'WEBP', kind, [0, 0, 0, 0]);
		const vp8x = bytes([...head('VP8X')], [0, 0, 0, 0], le24(1199), le24(799));
		expect(imageSize('image/webp', vp8x)).toEqual({ width: 1200, height: 800 });
		const w = 640 - 1;
		const h = 480 - 1;
		const bits = (w | (h << 14)) >>> 0;
		const vp8l = bytes(
			[...head('VP8L')],
			[0x2f],
			[bits & 255, (bits >>> 8) & 255, (bits >>> 16) & 255, (bits >>> 24) & 255],
			[0, 0, 0, 0, 0]
		);
		expect(imageSize('image/webp', vp8l)).toEqual({ width: 640, height: 480 });
		const vp8 = bytes(
			[...head('VP8 ')],
			[0, 0, 0],
			[0x9d, 0x01, 0x2a],
			le16(1024),
			le16(768),
			[0, 0]
		);
		expect(imageSize('image/webp', vp8)).toEqual({ width: 1024, height: 768 });
	});

	it('reads an SVG size from width and height, else the viewBox', () => {
		const enc = (s: string) => new TextEncoder().encode(s);
		expect(imageSize('image/svg+xml', enc('<svg width="400" height="300px" xmlns="x">'))).toEqual({
			width: 400,
			height: 300
		});
		expect(imageSize('image/svg+xml', enc('<svg viewBox="0 0 120 80" width="100%">'))).toEqual({
			width: 120,
			height: 80
		});
		expect(imageSize('image/svg+xml', enc('<svg>'))).toBeNull();
	});

	it('gives null for a file it cannot read, never a made-up size', () => {
		expect(imageSize('image/png', bytes([0x89], 'PNG', [1, 2, 3]))).toBeNull();
		expect(
			imageSize(
				'image/png',
				bytes([0x89], 'PNG', [13, 10, 26, 10], be32(13), 'IHDR', be32(0), be32(9))
			)
		).toBeNull();
		expect(imageSize('application/pdf', bytes('%PDF'))).toBeNull();
	});
});
