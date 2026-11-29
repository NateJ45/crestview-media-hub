// A small QR code encoder for the gear stickers: byte mode, error correction level M,
// versions 1 to 10 (up to 213 bytes, far more than a hub address needs). No dependency.
// Written from ISO/IEC 18004; qr.spec.ts pins known matrices that were decoded with an
// independent reader when this was built.

/** Per version (index 0 = version 1), level M: ec codewords per block and the block sizes. */
const BLOCKS: { ec: number; data: number[] }[] = [
	{ ec: 10, data: [16] },
	{ ec: 16, data: [28] },
	{ ec: 26, data: [44] },
	{ ec: 18, data: [32, 32] },
	{ ec: 24, data: [43, 43] },
	{ ec: 16, data: [27, 27, 27, 27] },
	{ ec: 18, data: [31, 31, 31, 31] },
	{ ec: 22, data: [38, 38, 39, 39] },
	{ ec: 22, data: [36, 36, 36, 37, 37] },
	{ ec: 26, data: [43, 43, 43, 43, 44] }
];

const ALIGN: number[][] = [
	[],
	[6, 18],
	[6, 22],
	[6, 26],
	[6, 30],
	[6, 34],
	[6, 22, 38],
	[6, 24, 42],
	[6, 26, 46],
	[6, 28, 50]
];

// GF(256) with the QR polynomial x^8 + x^4 + x^3 + x^2 + 1.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
	EXP[i] = x;
	LOG[x] = i;
	x <<= 1;
	if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Reed-Solomon: the `count` error correction codewords for one block. */
function ecc(data: number[], count: number): number[] {
	// Generator polynomial: product of (x - a^i), highest power first.
	let gen = [1];
	for (let i = 0; i < count; i++) {
		const next = new Array(gen.length + 1).fill(0);
		gen.forEach((g, j) => {
			next[j] ^= g;
			next[j + 1] ^= mul(g, EXP[i]);
		});
		gen = next;
	}
	const rem = new Array(count).fill(0);
	for (const byte of data) {
		const factor = byte ^ rem.shift()!;
		rem.push(0);
		for (let i = 0; i < count; i++) rem[i] ^= mul(gen[i + 1], factor);
	}
	return rem;
}

function codewords(bytes: Uint8Array, version: number): number[] {
	const spec = BLOCKS[version - 1];
	const capacity = spec.data.reduce((a, b) => a + b, 0);
	const bits: number[] = [];
	const push = (value: number, length: number) => {
		for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1);
	};
	push(0b0100, 4); // byte mode
	push(bytes.length, version < 10 ? 8 : 16);
	for (const b of bytes) push(b, 8);
	push(0, Math.min(4, capacity * 8 - bits.length));
	while (bits.length % 8) bits.push(0);
	const data: number[] = [];
	for (let i = 0; i < bits.length; i += 8) {
		data.push(bits.slice(i, i + 8).reduce((a, bit) => (a << 1) | bit, 0));
	}
	for (let pad = 0; data.length < capacity; pad++) data.push(pad % 2 ? 0x11 : 0xec);

	const blocks: number[][] = [];
	let at = 0;
	for (const size of spec.data) {
		blocks.push(data.slice(at, at + size));
		at += size;
	}
	const checks = blocks.map((b) => ecc(b, spec.ec));
	const out: number[] = [];
	const longest = Math.max(...spec.data);
	for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
	for (let i = 0; i < spec.ec; i++) for (const c of checks) out.push(c[i]);
	return out;
}

const MASKS: ((r: number, c: number) => boolean)[] = [
	(r, c) => (r + c) % 2 === 0,
	(r) => r % 2 === 0,
	(_r, c) => c % 3 === 0,
	(r, c) => (r + c) % 3 === 0,
	(r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
	(r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
	(r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
	(r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

/** BCH remainder, for the format (level and mask) and version bits. */
function bch(value: number, poly: number, bits: number): number {
	let rem = value;
	for (let i = 0; i < bits; i++) rem = (rem << 1) ^ ((rem >> (bits - 1)) & 1 ? poly : 0);
	return (value << bits) | (rem & ((1 << bits) - 1));
}

function penalty(m: boolean[][]): number {
	const n = m.length;
	let score = 0;
	const line = (get: (i: number) => boolean) => {
		let run = 1;
		for (let i = 1; i <= n; i++) {
			if (i < n && get(i) === get(i - 1)) run++;
			else {
				if (run >= 5) score += run - 2;
				run = 1;
			}
		}
		// The finder-like pattern 1011101 with four light cells on one side.
		let s = '';
		for (let i = 0; i < n; i++) s += get(i) ? '1' : '0';
		for (const p of ['10111010000', '00001011101']) {
			for (let at = s.indexOf(p); at >= 0; at = s.indexOf(p, at + 1)) score += 40;
		}
	};
	for (let i = 0; i < n; i++) {
		line((j) => m[i][j]);
		line((j) => m[j][i]);
	}
	let dark = 0;
	for (let r = 0; r < n; r++) {
		for (let c = 0; c < n; c++) {
			if (m[r][c]) dark++;
			if (r < n - 1 && c < n - 1) {
				const v = m[r][c];
				if (m[r + 1][c] === v && m[r][c + 1] === v && m[r + 1][c + 1] === v) score += 3;
			}
		}
	}
	score += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
	return score;
}

/** The dark and light modules (without the quiet zone) for a short text. */
export function qrMatrix(text: string): boolean[][] {
	const bytes = new TextEncoder().encode(text);
	const version =
		BLOCKS.findIndex((spec, i) => {
			const capacity = spec.data.reduce((a, b) => a + b, 0);
			return bytes.length <= capacity - (i + 1 < 10 ? 2 : 3);
		}) + 1;
	if (version === 0) throw new Error('qr: text too long');
	const n = 17 + version * 4;
	const grid: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false));
	const fixed: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false));
	const set = (r: number, c: number, dark: boolean) => {
		grid[r][c] = dark;
		fixed[r][c] = true;
	};

	for (let i = 0; i < n; i++) {
		set(6, i, i % 2 === 0);
		set(i, 6, i % 2 === 0);
	}
	for (const [row, col] of [
		[0, 0],
		[0, n - 7],
		[n - 7, 0]
	]) {
		for (let r = -1; r <= 7; r++) {
			for (let c = -1; c <= 7; c++) {
				if (row + r < 0 || row + r >= n || col + c < 0 || col + c >= n) continue;
				const d = Math.max(Math.abs(r - 3), Math.abs(c - 3));
				set(row + r, col + c, d !== 2 && d !== 4);
			}
		}
	}
	const centres = ALIGN[version - 1];
	const last = centres.length - 1;
	centres.forEach((r, i) => {
		centres.forEach((c, j) => {
			if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
			for (let dr = -2; dr <= 2; dr++) {
				for (let dc = -2; dc <= 2; dc++) {
					set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
				}
			}
		});
	});

	const format = (mask: number) => {
		// Level M is 00; then the mask; then BCH and the fixed XOR pattern.
		const bits = bch(mask, 0x537, 10) ^ 0x5412;
		const bit = (i: number) => ((bits >> i) & 1) === 1;
		for (let i = 0; i <= 5; i++) set(i, 8, bit(i));
		set(7, 8, bit(6));
		set(8, 8, bit(7));
		set(8, 7, bit(8));
		for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i));
		for (let i = 0; i < 8; i++) set(8, n - 1 - i, bit(i));
		for (let i = 8; i < 15; i++) set(n - 15 + i, 8, bit(i));
		set(n - 8, 8, true);
	};
	format(0); // reserve the cells before the data goes in

	if (version >= 7) {
		const bits = bch(version, 0x1f25, 12);
		for (let i = 0; i < 18; i++) {
			const dark = ((bits >> i) & 1) === 1;
			const a = n - 11 + (i % 3);
			const b = Math.floor(i / 3);
			set(b, a, dark);
			set(a, b, dark);
		}
	}

	// Data goes in two columns at a time from the bottom right, snaking up and down.
	const words = codewords(bytes, version);
	let at = 0;
	for (let right = n - 1; right >= 1; right -= 2) {
		if (right === 6) right = 5;
		const upward = ((right + 1) & 2) === 0;
		for (let step = 0; step < n; step++) {
			const r = upward ? n - 1 - step : step;
			for (const c of [right, right - 1]) {
				if (fixed[r][c]) continue;
				if (at < words.length * 8) {
					grid[r][c] = ((words[at >> 3] >> (7 - (at & 7))) & 1) === 1;
					at++;
				}
			}
		}
	}

	const apply = (mask: number) => {
		for (let r = 0; r < n; r++) {
			for (let c = 0; c < n; c++) {
				if (!fixed[r][c] && MASKS[mask](r, c)) grid[r][c] = !grid[r][c];
			}
		}
	};
	let best = 0;
	let bestScore = Infinity;
	for (let mask = 0; mask < 8; mask++) {
		apply(mask);
		format(mask);
		const score = penalty(grid);
		if (score < bestScore) {
			best = mask;
			bestScore = score;
		}
		apply(mask); // xor again to undo
	}
	apply(best);
	format(best);
	return grid;
}

export interface QrSvg {
	/** Width and height in modules, quiet zone included. */
	size: number;
	/** One path of unit squares: draw it black on white. */
	path: string;
}

/** The code as one SVG path, with the four-module quiet zone around it. */
export function qrSvg(text: string, quiet = 4): QrSvg {
	const m = qrMatrix(text);
	let path = '';
	m.forEach((row, r) => {
		for (let c = 0; c < row.length; c++) {
			if (!row[c]) continue;
			let run = 1;
			while (row[c + run]) run++;
			path += `M${c + quiet} ${r + quiet}h${run}v1h-${run}z`;
			c += run;
		}
	});
	return { size: m.length + quiet * 2, path };
}
