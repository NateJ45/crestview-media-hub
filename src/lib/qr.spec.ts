// The hand-written QR encoder. The pinned matrices below were each decoded back to the exact
// address with an independent reader (jsQR) when this was built, versions 1 to 10; a change to
// the encoder that moves a single module fails here. The test also reads the data back itself:
// format bits, unmasking and the zigzag, so the address is checked, not only a hash.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { qrMatrix, qrSvg } from './qr';

const bitsOf = (m: boolean[][]) => m.map((r) => r.map((d) => (d ? '1' : '0')).join('')).join('\n');
const hash = (text: string) =>
	createHash('sha256')
		.update(bitsOf(qrMatrix(text)))
		.digest('hex')
		.slice(0, 16);

const MASKS = [
	(r: number, c: number) => (r + c) % 2 === 0,
	(r: number) => r % 2 === 0,
	(_r: number, c: number) => c % 3 === 0,
	(r: number, c: number) => (r + c) % 3 === 0,
	(r: number, c: number) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
	(r: number, c: number) => ((r * c) % 2) + ((r * c) % 3) === 0,
	(r: number, c: number) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
	(r: number, c: number) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

/**
 * Reads a clean version 1 to 3 symbol (one block, one alignment pattern at most): enough to
 * prove a sticker address comes back out. No error correction, so nothing may be damaged.
 */
function readSmall(m: boolean[][]): string {
	const n = m.length;
	let format = 0;
	for (let i = 0; i < 8; i++) format |= (m[8][n - 1 - i] ? 1 : 0) << i;
	for (let i = 8; i < 15; i++) format |= (m[n - 15 + i][8] ? 1 : 0) << i;
	const mask = ((format ^ 0x5412) >> 10) & 7;
	const version = (n - 17) / 4;
	const align = version > 1 ? n - 7 : -10;
	const reserved = (r: number, c: number) =>
		r === 6 ||
		c === 6 ||
		(r < 9 && (c < 9 || c >= n - 8)) ||
		(c < 9 && r >= n - 8) ||
		(Math.abs(r - align) <= 2 && Math.abs(c - align) <= 2);
	const bits: number[] = [];
	for (let right = n - 1; right >= 1; right -= 2) {
		if (right === 6) right = 5;
		const upward = ((right + 1) & 2) === 0;
		for (let step = 0; step < n; step++) {
			const r = upward ? n - 1 - step : step;
			for (const c of [right, right - 1]) {
				if (!reserved(r, c)) bits.push(m[r][c] !== MASKS[mask](r, c) ? 1 : 0);
			}
		}
	}
	const take = (at: number, len: number) =>
		bits.slice(at, at + len).reduce((a, b) => (a << 1) | b, 0);
	expect(take(0, 4)).toBe(4); // byte mode
	const length = take(4, 8);
	return new TextDecoder().decode(Uint8Array.from({ length }, (_, i) => take(12 + i * 8, 8)));
}

describe('qr', () => {
	it('reads back to the exact sticker address', () => {
		for (const url of [
			'http://a.test/g/abc234',
			'https://hub.example.org/g/x7k9mq',
			'https://media.example.org/g/222222'
		]) {
			const m = qrMatrix(url);
			expect(m.length).toBeLessThanOrEqual(29);
			expect(readSmall(m)).toBe(url);
		}
	});

	it('draws exactly the matrices that were decoded by an independent reader', () => {
		expect(hash('https://example.com/g/abc234')).toMatchInlineSnapshot(`"06215e1fffbc3d71"`);
		expect(
			hash('https://crestview-media-hub.example-subdomain.workers.dev/g/x7k9mq')
		).toMatchInlineSnapshot(`"9444a161b62310bf"`);
		expect(hash('z'.repeat(213))).toMatchInlineSnapshot(`"f6862dc828d614e5"`);
	});

	it('grows with the text and refuses what will not fit', () => {
		expect(qrMatrix('a').length).toBe(21);
		expect(qrMatrix('z'.repeat(213)).length).toBe(57);
		expect(() => qrMatrix('z'.repeat(214))).toThrow();
	});

	it('makes an SVG path with a four-module quiet zone', () => {
		const m = qrMatrix('https://example.com/g/abc234');
		const svg = qrSvg('https://example.com/g/abc234');
		expect(svg.size).toBe(m.length + 8);
		const drawn = [...svg.path.matchAll(/M\d+ \d+h(\d+)v1h-\d+z/g)].reduce(
			(sum, x) => sum + Number(x[1]),
			0
		);
		expect(drawn).toBe(m.flat().filter(Boolean).length);
		expect(svg.path.startsWith('M4 4h7')).toBe(true);
	});
});
