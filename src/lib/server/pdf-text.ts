// A small PDF text reader, enough for the planner's orders of worship. Written for Google Docs
// PDFs (Flate content streams, Type0 and TrueType fonts with ToUnicode maps) and widened on
// 2026-12-02 for what Word, Pages and "Print to PDF" write: objects packed in object streams,
// a cross-reference stream instead of a trailer, and plain fonts with no ToUnicode map (read as
// Windows text, with the font's own /Differences names). It gives the text of each page as
// lines, left to right, split where a wide gap separates two pieces (the way the order sets
// "who" and "[where]" at the right edge). No layout guessing beyond that: anything it cannot
// follow gives null, and the caller shows the file itself.
//
// Not a general PDF library: no encryption, no Type3 fonts, no text inside form XObjects, no
// scanned pages (pictures of text). Those give null or no lines.
//
// Still no dependency: read-capped.ts is our own few lines over the platform's
// DecompressionStream.
import { inflateCapped } from './read-capped';

type Ref = { ref: number };
type Val = number | string | boolean | null | Ref | Name | Val[] | Dict;
type Name = { name: string };
type Dict = { dict: Record<string, Val> };

/** One line of a page: where it starts, its type size, and its pieces split at wide gaps. */
export interface PdfTextLine {
	page: number;
	/** Left edge of the first piece, in points from the page's left. */
	x: number;
	/** Baseline, in points from the page's top. */
	y: number;
	size: number;
	segments: string[];
}

interface Run {
	page: number;
	x: number;
	y: number;
	end: number;
	size: number;
	text: string;
}

// `inflated` is every unpacked stream together (a small Flate stream can unpack to gigabytes, so
// unpacking stops at the cap); `entries` is every ToUnicode code and width-table entry together
// (one short range line can ask for 65,536). Passing either gives null.
const LIMITS = {
	bytes: 5_000_000,
	pages: 12,
	objects: 5_000,
	ops: 400_000,
	inflated: 16_000_000,
	entries: 200_000
};
/** The defaults suit an order of worship; the document library asks for more. */
export type PdfLimits = Partial<typeof LIMITS>;

const isRef = (v: unknown): v is Ref => typeof v === 'object' && v !== null && 'ref' in v;
const isName = (v: unknown): v is Name => typeof v === 'object' && v !== null && 'name' in v;
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && 'dict' in v;

function latin1(bytes: Uint8Array): string {
	let s = '';
	for (let i = 0; i < bytes.length; i += 0x8000)
		s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return s;
}

// ---------------------------------------------------------------------------------------------
// Lexer (objects and content streams share it)

type Tok =
	| { t: 'num'; v: number }
	| { t: 'name'; v: string }
	| { t: 'str'; v: string }
	| { t: 'op'; v: string }
	| { t: 'punct'; v: '<<' | '>>' | '[' | ']' };

const WS = /[\0\t\n\f\r ]/;
const DELIM = /[()<>[\]{}/%\0\t\n\f\r ]/;

class Lexer {
	pos: number;
	private s: string;
	private end: number;
	constructor(s: string, start = 0, end = s.length) {
		this.s = s;
		this.pos = start;
		this.end = end;
	}

	next(): Tok | null {
		const s = this.s;
		while (this.pos < this.end) {
			const c = s[this.pos];
			if (WS.test(c)) this.pos++;
			else if (c === '%') {
				while (this.pos < this.end && s[this.pos] !== '\n' && s[this.pos] !== '\r') this.pos++;
			} else break;
		}
		if (this.pos >= this.end) return null;
		const c = s[this.pos];
		if (c === '<' && s[this.pos + 1] === '<') {
			this.pos += 2;
			return { t: 'punct', v: '<<' };
		}
		if (c === '>' && s[this.pos + 1] === '>') {
			this.pos += 2;
			return { t: 'punct', v: '>>' };
		}
		if (c === '[' || c === ']') {
			this.pos++;
			return { t: 'punct', v: c };
		}
		if (c === '<') {
			const close = s.indexOf('>', this.pos);
			if (close < 0 || close > this.end) throw new Error('hex');
			const hex = s.slice(this.pos + 1, close).replace(/[^0-9a-fA-F]/g, '');
			this.pos = close + 1;
			const padded = hex.length % 2 ? hex + '0' : hex;
			let v = '';
			for (let i = 0; i < padded.length; i += 2)
				v += String.fromCharCode(parseInt(padded.slice(i, i + 2), 16));
			return { t: 'str', v };
		}
		if (c === '(') return { t: 'str', v: this.literal() };
		if (c === '/') {
			let j = this.pos + 1;
			while (j < this.end && !DELIM.test(s[j])) j++;
			const v = s
				.slice(this.pos + 1, j)
				.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
			this.pos = j;
			return { t: 'name', v };
		}
		let j = this.pos;
		while (j < this.end && !DELIM.test(s[j])) j++;
		if (j === this.pos) {
			this.pos++;
			return { t: 'op', v: c };
		}
		const word = s.slice(this.pos, j);
		this.pos = j;
		if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) return { t: 'num', v: Number(word) };
		return { t: 'op', v: word };
	}

	private literal(): string {
		const s = this.s;
		let depth = 0;
		let out = '';
		this.pos++;
		while (this.pos < this.end) {
			const c = s[this.pos++];
			if (c === '\\') {
				const n = s[this.pos++];
				const esc: Record<string, string> = {
					n: '\n',
					r: '\r',
					t: '\t',
					b: '\b',
					f: '\f',
					'(': '(',
					')': ')',
					'\\': '\\'
				};
				if (n in esc) out += esc[n];
				else if (/[0-7]/.test(n)) {
					let oct = n;
					while (oct.length < 3 && /[0-7]/.test(s[this.pos])) oct += s[this.pos++];
					out += String.fromCharCode(parseInt(oct, 8) & 0xff);
				} else if (n === '\r') {
					if (s[this.pos] === '\n') this.pos++;
				} else if (n !== '\n') out += n;
			} else if (c === '(') {
				depth++;
				out += c;
			} else if (c === ')') {
				if (depth === 0) return out;
				depth--;
				out += c;
			} else out += c;
		}
		throw new Error('string');
	}
}

/** Read one value; refs ("12 0 R") are folded in. */
function readValue(lx: Lexer, first?: Tok | null): Val {
	const tok = first === undefined ? lx.next() : first;
	if (!tok) throw new Error('eof');
	if (tok.t === 'num') {
		const save = lx.pos;
		const b = lx.next();
		if (b?.t === 'num') {
			const r = lx.next();
			if (r?.t === 'op' && r.v === 'R') return { ref: tok.v };
		}
		lx.pos = save;
		return tok.v;
	}
	if (tok.t === 'name') return { name: tok.v };
	if (tok.t === 'str') return tok.v;
	if (tok.t === 'punct' && tok.v === '[') {
		const arr: Val[] = [];
		for (;;) {
			const t = lx.next();
			if (!t) throw new Error('array');
			if (t.t === 'punct' && t.v === ']') return arr;
			arr.push(readValue(lx, t));
		}
	}
	if (tok.t === 'punct' && tok.v === '<<') {
		const dict: Record<string, Val> = {};
		for (;;) {
			const k = lx.next();
			if (!k) throw new Error('dict');
			if (k.t === 'punct' && k.v === '>>') return { dict };
			if (k.t !== 'name') throw new Error('key');
			dict[k.v] = readValue(lx);
		}
	}
	if (tok.t === 'op') {
		if (tok.v === 'true') return true;
		if (tok.v === 'false') return false;
		if (tok.v === 'null') return null;
	}
	throw new Error('value');
}

// ---------------------------------------------------------------------------------------------
// Objects

interface PdfObj {
	value: Val;
	stream: Uint8Array | null;
}

class Doc {
	private objs = new Map<number, PdfObj>();
	private cache = new Map<number, Uint8Array>();
	private s: string;

	private limits: typeof LIMITS;
	/** Unpacked bytes still allowed, across every stream. */
	private inflatedLeft: number;
	/** Map and width-table entries still allowed, across every font. */
	private entriesLeft: number;

	constructor(s: string, bytes: Uint8Array, limits: typeof LIMITS) {
		this.s = s;
		this.limits = limits;
		this.inflatedLeft = limits.inflated;
		this.entriesLeft = limits.entries;
		const re = /(\d+)\s+(\d+)\s+obj\b/g;
		let m: RegExpExecArray | null;
		let count = 0;
		while ((m = re.exec(s))) {
			if (++count > limits.objects) throw new Error('objects');
			const num = Number(m[1]);
			const lx = new Lexer(s, re.lastIndex);
			const value = readValue(lx);
			let stream: Uint8Array | null = null;
			const after = new Lexer(s, lx.pos);
			const save = after.pos;
			const kw = after.next();
			if (kw?.t === 'op' && kw.v === 'stream' && isDict(value)) {
				let start = after.pos;
				if (s[start] === '\r') start++;
				if (s[start] === '\n') start++;
				const len = value.dict.Length;
				let end = typeof len === 'number' ? start + len : -1;
				if (end < start || s.slice(end, end + 12).indexOf('endstream') < 0) {
					end = s.indexOf('endstream', start);
					if (end < 0) throw new Error('stream');
					if (s[end - 1] === '\n') end--;
					if (s[end - 1] === '\r') end--;
				}
				stream = bytes.subarray(start, end);
				re.lastIndex = end;
			} else {
				re.lastIndex = save;
			}
			this.objs.set(num, { value, stream });
		}
	}

	/** A stream's bytes with its Flate filters undone; null for a filter this does not read. */
	private async decode(o: PdfObj): Promise<Uint8Array | null> {
		if (!o.stream || !isDict(o.value)) return null;
		const f = this.get(o.value.dict.Filter);
		const filters = Array.isArray(f) ? f : f === undefined ? [] : [f];
		let data = o.stream;
		for (const raw of filters) {
			const one = this.get(raw);
			if (!isName(one) || one.name !== 'FlateDecode') return null;
			// Stops unpacking the moment the whole file's allowance runs out.
			const out = await inflateCapped(data, 'deflate', this.inflatedLeft);
			if (!out) throw new Error('inflate');
			this.inflatedLeft -= out.length;
			data = out;
		}
		return data;
	}

	/** Take `n` map or width-table entries from the file's allowance; throws when it runs out. */
	spend(n: number): void {
		this.entriesLeft -= n;
		if (this.entriesLeft < 0) throw new Error('entries');
	}

	/**
	 * Unpack object streams (PDF 1.5: Word, Pages and most "Save as PDF" writers put the page
	 * tree and fonts in them). An object written directly in the file keeps its own value.
	 */
	async expand(): Promise<void> {
		let count = this.objs.size;
		for (const o of [...this.objs.values()]) {
			if (!isDict(o.value) || !o.stream) continue;
			const type = o.value.dict.Type;
			if (!isName(type) || type.name !== 'ObjStm') continue;
			const n = this.get(o.value.dict.N);
			const first = this.get(o.value.dict.First);
			if (typeof n !== 'number' || typeof first !== 'number' || n < 0 || n > this.limits.objects)
				continue;
			const data = await this.decode(o);
			if (!data) continue;
			const text = latin1(data);
			const head = new Lexer(text, 0, Math.min(first, text.length));
			const index: [number, number][] = [];
			for (let i = 0; i < n; i++) {
				const a = head.next();
				const b = head.next();
				if (a?.t !== 'num' || b?.t !== 'num') break;
				index.push([a.v, b.v]);
			}
			for (const [num, off] of index) {
				if (this.objs.has(num)) continue;
				if (++count > this.limits.objects) throw new Error('objects');
				try {
					this.objs.set(num, { value: readValue(new Lexer(text, first + off)), stream: null });
				} catch {
					// one unreadable object does not lose the rest
				}
			}
		}
	}

	/** The document catalog: from the last trailer, else the cross-reference stream, else by type. */
	private root(): Record<string, Val> | null {
		let root: Record<string, Val> | null = null;
		for (const m of this.s.matchAll(/trailer\s*<</g)) {
			try {
				const t = readValue(new Lexer(this.s, m.index + 'trailer'.length));
				const r = isDict(t) ? this.dict(t.dict.Root) : null;
				if (r) root = r;
			} catch {
				// the word inside a stream, not a trailer
			}
		}
		if (root) return root;
		const typed = (name: string) =>
			[...this.objs.values()].filter(
				(o) => isDict(o.value) && isName(o.value.dict.Type) && o.value.dict.Type.name === name
			);
		for (const o of typed('XRef')) {
			const r = isDict(o.value) ? this.dict(o.value.dict.Root) : null;
			if (r) root = r;
		}
		if (root) return root;
		const cat = typed('Catalog').pop();
		return cat && isDict(cat.value) ? cat.value.dict : null;
	}

	get(v: Val | undefined): Val | undefined {
		let cur = v;
		for (let i = 0; i < 8 && isRef(cur); i++) cur = this.objs.get(cur.ref)?.value;
		return cur;
	}

	dict(v: Val | undefined): Record<string, Val> | null {
		const d = this.get(v);
		return isDict(d) ? d.dict : null;
	}

	async streamOf(v: Val | undefined): Promise<Uint8Array | null> {
		if (!isRef(v)) return null;
		const hit = this.cache.get(v.ref);
		if (hit) return hit;
		const o = this.objs.get(v.ref);
		const data = o ? await this.decode(o) : null;
		if (!data) return null;
		this.cache.set(v.ref, data);
		return data;
	}

	/** The page dicts in reading order, with inherited Resources filled in. */
	pages(): Record<string, Val>[] {
		const root = this.root();
		const out: Record<string, Val>[] = [];
		const walk = (node: Val | undefined, res: Val | undefined, depth: number) => {
			const d = this.dict(node);
			if (!d || depth > 10 || out.length >= this.limits.pages) return;
			const r = d.Resources ?? res;
			const type = this.get(d.Type);
			if (isName(type) && type.name === 'Page') out.push({ ...d, Resources: r ?? null });
			else {
				const kids = this.get(d.Kids);
				if (Array.isArray(kids)) for (const k of kids) walk(k, r, depth + 1);
			}
		};
		if (root) walk(root.Pages, undefined, 0);
		return out;
	}
}

// ---------------------------------------------------------------------------------------------
// Fonts

interface Font {
	bytesPerCode: number;
	toUnicode: Map<number, string> | null;
	widths: (code: number) => number;
}

function utf16(bin: string): string {
	let out = '';
	for (let i = 0; i + 1 < bin.length; i += 2)
		out += String.fromCharCode((bin.charCodeAt(i) << 8) | bin.charCodeAt(i + 1));
	return out;
}

const codeOf = (bin: string) => {
	let n = 0;
	for (let i = 0; i < bin.length; i++) n = n * 256 + bin.charCodeAt(i);
	return n;
};

/**
 * A ToUnicode CMap: code -> text, and how many bytes a code takes. `spend` takes each entry from
 * the file's allowance before it is made, and throws when there is none left.
 */
function readCMap(
	text: string,
	spend: (n: number) => void
): { map: Map<number, string>; bytes: number } {
	const map = new Map<number, string>();
	let bytes = 0;
	const lx = new Lexer(text);
	const pending: Val[] = [];
	for (let tok = lx.next(); tok; tok = lx.next()) {
		if (tok.t !== 'op') {
			pending.push(readValue(lx, tok));
			continue;
		}
		if (tok.v === 'endcodespacerange') {
			for (const v of pending) if (typeof v === 'string') bytes = Math.max(bytes, v.length);
		} else if (tok.v === 'endbfchar') {
			for (let i = 0; i + 1 < pending.length; i += 2) {
				const [src, dst] = [pending[i], pending[i + 1]];
				if (typeof src === 'string' && typeof dst === 'string') {
					spend(1);
					map.set(codeOf(src), utf16(dst));
				}
			}
		} else if (tok.v === 'endbfrange') {
			for (let i = 0; i + 2 < pending.length; i += 3) {
				const [lo, hi, dst] = [pending[i], pending[i + 1], pending[i + 2]];
				if (typeof lo !== 'string' || typeof hi !== 'string') continue;
				const a = codeOf(lo),
					b = codeOf(hi);
				if (b < a || b - a > 0xffff) continue;
				if (typeof dst === 'string') {
					spend(b - a + 1);
					const base = utf16(dst);
					const last = base.charCodeAt(base.length - 1);
					for (let c = a; c <= b; c++)
						map.set(c, base.slice(0, -1) + String.fromCharCode(last + (c - a)));
				} else if (Array.isArray(dst)) {
					spend(Math.min(dst.length, b - a + 1));
					dst.forEach((d, k) => {
						if (typeof d === 'string' && a + k <= b) map.set(a + k, utf16(d));
					});
				}
			}
		}
		pending.length = 0;
	}
	return { map, bytes };
}

/** Windows-1252 for 0x80 to 0x9f: where curly quotes, dashes and the bullet sit in a plain font. */
const CP1252 = [
	0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152,
	0x8d, 0x17d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122,
	0x161, 0x203a, 0x153, 0x9d, 0x17e, 0x178
];

/** Glyph names a font's /Differences can use, beyond single letters and "uniXXXX". */
const GLYPHS: Record<string, string> = {
	space: ' ',
	nbspace: ' ',
	hyphen: '-',
	minus: '-',
	period: '.',
	comma: ',',
	colon: ':',
	semicolon: ';',
	exclam: '!',
	question: '?',
	slash: '/',
	bar: '|',
	ampersand: '&',
	at: '@',
	numbersign: '#',
	percent: '%',
	dollar: '$',
	plus: '+',
	equal: '=',
	asterisk: '*',
	underscore: '_',
	parenleft: '(',
	parenright: ')',
	bracketleft: '[',
	bracketright: ']',
	quotesingle: "'",
	quotedbl: '"',
	quoteleft: String.fromCharCode(0x2018),
	quoteright: String.fromCharCode(0x2019),
	quotedblleft: String.fromCharCode(0x201c),
	quotedblright: String.fromCharCode(0x201d),
	endash: String.fromCharCode(0x2013),
	emdash: String.fromCharCode(0x2014),
	bullet: String.fromCharCode(0x2022),
	ellipsis: String.fromCharCode(0x2026),
	fi: 'fi',
	fl: 'fl',
	ff: 'ff',
	ffi: 'ffi',
	ffl: 'ffl',
	zero: '0',
	one: '1',
	two: '2',
	three: '3',
	four: '4',
	five: '5',
	six: '6',
	seven: '7',
	eight: '8',
	nine: '9'
};

function glyphChar(name: string): string | null {
	if (/^[A-Za-z]$/.test(name)) return name;
	if (name in GLYPHS) return GLYPHS[name];
	const uni = /^uni([0-9A-Fa-f]{4})$/.exec(name);
	return uni ? String.fromCharCode(parseInt(uni[1], 16)) : null;
}

/** A plain (one byte) font with no ToUnicode map: Windows text plus the font's /Differences. */
function simpleEncoding(doc: Doc, encoding: Val | undefined): Map<number, string> {
	const map = new Map<number, string>();
	for (let c = 0; c < 256; c++)
		map.set(c, String.fromCharCode(c >= 0x80 && c <= 0x9f ? CP1252[c - 0x80] : c));
	const diffs = doc.get(doc.dict(encoding)?.Differences);
	if (Array.isArray(diffs)) {
		let code = 0;
		for (const d of diffs) {
			const v = doc.get(d);
			if (typeof v === 'number') code = v;
			else if (isName(v)) {
				const ch = glyphChar(v.name);
				if (ch !== null) map.set(code, ch);
				code++;
			}
		}
	}
	return map;
}

/** Fonts already read, per file and font object, so a font shared by pages is read (and spent) once. */
const fontsRead = new WeakMap<Doc, Map<number, Promise<Font>>>();

function readFontOnce(doc: Doc, v: Val | undefined): Promise<Font> {
	if (!isRef(v)) return readFont(doc, v);
	let seen = fontsRead.get(doc);
	if (!seen) fontsRead.set(doc, (seen = new Map()));
	let f = seen.get(v.ref);
	if (!f) seen.set(v.ref, (f = readFont(doc, v)));
	return f;
}

async function readFont(doc: Doc, v: Val | undefined): Promise<Font> {
	const d = doc.dict(v) ?? {};
	const sub = doc.get(d.Subtype);
	const type0 = isName(sub) && sub.name === 'Type0';
	let toUnicode: Map<number, string> | null = null;
	let bytesPerCode = type0 ? 2 : 1;
	const cmap = await doc.streamOf(d.ToUnicode);
	if (cmap) {
		const r = readCMap(latin1(cmap), (n) => doc.spend(n));
		toUnicode = r.map;
		if (r.bytes) bytesPerCode = r.bytes;
	}
	if (type0) {
		const descendants = doc.get(d.DescendantFonts);
		const cid = doc.dict(Array.isArray(descendants) ? descendants[0] : undefined) ?? {};
		const dw = doc.get(cid.DW);
		const fallback = typeof dw === 'number' ? dw : 1000;
		const table = new Map<number, number>();
		const w = doc.get(cid.W);
		if (Array.isArray(w)) {
			for (let i = 0; i < w.length;) {
				const a = doc.get(w[i]);
				const b = doc.get(w[i + 1]);
				if (typeof a !== 'number') break;
				if (Array.isArray(b)) {
					doc.spend(b.length);
					b.forEach((x, k) => {
						const n = doc.get(x);
						if (typeof n === 'number') table.set(a + k, n);
					});
					i += 2;
				} else {
					const c = doc.get(w[i + 2]);
					if (typeof b !== 'number' || typeof c !== 'number' || b - a > 0xffff) break;
					if (b >= a) doc.spend(b - a + 1);
					for (let k = a; k <= b; k++) table.set(k, c);
					i += 3;
				}
			}
		}
		return { bytesPerCode, toUnicode, widths: (c) => table.get(c) ?? fallback };
	}
	toUnicode ??= simpleEncoding(doc, d.Encoding);
	const first = doc.get(d.FirstChar);
	const list = doc.get(d.Widths);
	const fc = typeof first === 'number' ? first : 0;
	const ws = Array.isArray(list) ? list.map((x) => doc.get(x)) : [];
	return {
		bytesPerCode,
		toUnicode,
		widths: (c) => {
			const n = ws[c - fc];
			return typeof n === 'number' ? n : 500;
		}
	};
}

// ---------------------------------------------------------------------------------------------
// Content streams

type M = [number, number, number, number, number, number];
const ID: M = [1, 0, 0, 1, 0, 0];
const mul = (a: M, b: M): M => [
	a[0] * b[0] + a[1] * b[2],
	a[0] * b[1] + a[1] * b[3],
	a[2] * b[0] + a[3] * b[2],
	a[2] * b[1] + a[3] * b[3],
	a[4] * b[0] + a[5] * b[2] + b[4],
	a[4] * b[1] + a[5] * b[3] + b[5]
];

async function pageRuns(doc: Doc, page: Record<string, Val>, n: number, budget: { ops: number }) {
	const runs: Run[] = [];
	const box = doc.get(page.MediaBox);
	const top =
		Array.isArray(box) && typeof doc.get(box[3]) === 'number' ? (doc.get(box[3]) as number) : 792;
	const res = doc.dict(page.Resources) ?? {};
	const fontDict = doc.dict(res.Font) ?? {};
	const fonts = new Map<string, Font>();
	const contents = doc.get(page.Contents);
	const parts = Array.isArray(contents) ? contents : [page.Contents];
	let text = '';
	for (const p of parts) {
		const data = await doc.streamOf(p as Val);
		if (!data) throw new Error('contents');
		text += latin1(data) + '\n';
	}

	let ctm: M = ID;
	const stack: M[] = [];
	let tm: M = ID,
		tlm: M = ID;
	let font: Font | null = null;
	let fs = 0,
		tc = 0,
		tw = 0,
		th = 1,
		tl = 0,
		rise = 0;
	const ops: Val[] = [];
	const lx = new Lexer(text);

	const show = (str: string, adjust: Val[] | null) => {
		if (!font) return;
		const f = font;
		const trm = mul([fs * th, 0, 0, fs, 0, rise], mul(tm, ctm));
		const start = trm[4];
		const y = top - trm[5];
		const size = Math.hypot(trm[2], trm[3]);
		let out = '';
		const advance = (w: number) => {
			tm = mul([1, 0, 0, 1, w, 0], tm);
		};
		const glyphs = (s: string) => {
			for (let i = 0; i + f.bytesPerCode <= s.length; i += f.bytesPerCode) {
				const code = codeOf(s.slice(i, i + f.bytesPerCode));
				const ch = f.toUnicode ? (f.toUnicode.get(code) ?? '') : String.fromCharCode(code);
				out += ch;
				const space = f.bytesPerCode === 1 && code === 32 ? tw : 0;
				advance(((f.widths(code) / 1000) * fs + tc + space) * th);
			}
		};
		if (adjust) {
			for (const a of adjust) {
				if (typeof a === 'string') glyphs(a);
				else if (typeof a === 'number') {
					if (a < -250 && !out.endsWith(' ')) out += ' ';
					advance((-a / 1000) * fs * th);
				}
			}
		} else glyphs(str);
		const endM = mul([fs * th, 0, 0, fs, 0, rise], mul(tm, ctm));
		if (out) runs.push({ page: n, x: start, y, end: endM[4], size, text: out });
	};

	for (let tok = lx.next(); tok; tok = lx.next()) {
		if (--budget.ops < 0) throw new Error('ops');
		if (tok.t !== 'op') {
			ops.push(readValue(lx, tok));
			continue;
		}
		const num = (i: number) => {
			const v = ops[ops.length - i];
			return typeof v === 'number' ? v : 0;
		};
		switch (tok.v) {
			case 'q':
				stack.push(ctm);
				break;
			case 'Q':
				ctm = stack.pop() ?? ID;
				break;
			case 'cm':
				ctm = mul([num(6), num(5), num(4), num(3), num(2), num(1)], ctm);
				break;
			case 'BT':
				tm = tlm = ID;
				break;
			case 'Tf': {
				const name = ops[ops.length - 2];
				fs = num(1);
				if (isName(name)) {
					let f = fonts.get(name.name);
					if (!f) {
						f = await readFontOnce(doc, fontDict[name.name]);
						fonts.set(name.name, f);
					}
					font = f;
				}
				break;
			}
			case 'Tc':
				tc = num(1);
				break;
			case 'Tw':
				tw = num(1);
				break;
			case 'Tz':
				th = num(1) / 100;
				break;
			case 'TL':
				tl = num(1);
				break;
			case 'Ts':
				rise = num(1);
				break;
			case 'Td':
				tlm = mul([1, 0, 0, 1, num(2), num(1)], tlm);
				tm = tlm;
				break;
			case 'TD':
				tl = -num(1);
				tlm = mul([1, 0, 0, 1, num(2), num(1)], tlm);
				tm = tlm;
				break;
			case 'Tm':
				tlm = tm = [num(6), num(5), num(4), num(3), num(2), num(1)];
				break;
			case 'T*':
				tlm = mul([1, 0, 0, 1, 0, -tl], tlm);
				tm = tlm;
				break;
			case 'Tj': {
				const s = ops[ops.length - 1];
				if (typeof s === 'string') show(s, null);
				break;
			}
			case "'": {
				tlm = mul([1, 0, 0, 1, 0, -tl], tlm);
				tm = tlm;
				const s = ops[ops.length - 1];
				if (typeof s === 'string') show(s, null);
				break;
			}
			case '"': {
				tw = num(3);
				tc = num(2);
				tlm = mul([1, 0, 0, 1, 0, -tl], tlm);
				tm = tlm;
				const s = ops[ops.length - 1];
				if (typeof s === 'string') show(s, null);
				break;
			}
			case 'TJ': {
				const a = ops[ops.length - 1];
				if (Array.isArray(a)) show('', a);
				break;
			}
			case 'BI': {
				// Inline image: skip to EI.
				const ei = text.indexOf('EI', lx.pos);
				lx.pos = ei < 0 ? text.length : ei + 2;
				break;
			}
		}
		ops.length = 0;
	}
	return runs;
}

/** Group runs into lines (same baseline) and split each line where a wide gap opens. */
export function linesOf(runs: Run[], gapEm = 1.5): PdfTextLine[] {
	const sorted = [...runs].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
	const lines: Run[][] = [];
	for (const r of sorted) {
		const last = lines[lines.length - 1];
		if (last && last[0].page === r.page && Math.abs(last[0].y - r.y) <= r.size * 0.4) last.push(r);
		else lines.push([r]);
	}
	return lines
		.map((line) => {
			line.sort((a, b) => a.x - b.x);
			// The gap is measured between visible glyphs: Google Docs sets a tab as a run of
			// spaces, so "Neighbors      Pastor" is one wide gap, while "Nixon  [Center" is not.
			const segments: string[] = [];
			let cur = '';
			let inkEnd: number | null = null;
			let prevEnd: number | null = null;
			let firstInk: Run | null = null;
			for (const r of line) {
				const ink = r.text.trim() !== '';
				if (ink) {
					const x = r.x;
					if (inkEnd !== null && x - inkEnd > gapEm * r.size) {
						segments.push(cur);
						cur = '';
					} else if (
						prevEnd !== null &&
						x - prevEnd > r.size * 0.15 &&
						!cur.endsWith(' ') &&
						!r.text.startsWith(' ')
					)
						cur += ' ';
					firstInk ??= r;
				}
				cur += r.text;
				if (ink) inkEnd = r.text.endsWith(' ') ? r.x + (r.end - r.x) * 0.5 : r.end;
				prevEnd = r.end;
			}
			segments.push(cur);
			const clean = segments.map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
			const size = Math.max(...line.map((r) => r.size));
			const at = firstInk ?? line[0];
			return { page: at.page, x: at.x, y: at.y, size, segments: clean };
		})
		.filter((l) => l.segments.length);
}

/** The text lines of a PDF, page by page, top to bottom. Null when it cannot be read. */
export async function readPdfLines(
	bytes: Uint8Array,
	more: PdfLimits = {}
): Promise<PdfTextLine[] | null> {
	const limits = { ...LIMITS, ...more };
	try {
		if (bytes.length > limits.bytes) return null;
		const s = latin1(bytes);
		if (!s.startsWith('%PDF-') || /\/Encrypt\b/.test(s)) return null;
		const doc = new Doc(s, bytes, limits);
		await doc.expand();
		const pages = doc.pages();
		if (!pages.length) return null;
		const budget = { ops: limits.ops };
		const runs: Run[] = [];
		for (let i = 0; i < pages.length; i++)
			runs.push(...(await pageRuns(doc, pages[i], i + 1, budget)));
		return linesOf(runs);
	} catch {
		return null;
	}
}
