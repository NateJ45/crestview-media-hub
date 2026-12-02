// Test helper: build a small PDF shaped like a Google Docs export (a Type0 font with a
// ToUnicode map and widths, Flate content stream, text placed with Tm and TJ, tabs as runs of
// spaces). Placeholder content only: never a real order of worship.
import { deflateSync } from 'node:zlib';

/** A piece of text on a line: where it starts (points from the left) and what it says. */
export type PdfPiece = { x: number; text: string };
/** One line: its baseline (points from the top), type size and pieces. */
export type PdfTestLine = { y: number; size?: number; pieces: PdfPiece[] };

const WIDTH = 500; // every glyph half an em wide (the font's DW)

const hex = (s: string) =>
	[...s].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');

/**
 * Build the PDF bytes. Each piece is drawn as one TJ, a space run as its own TJ (as Skia does).
 * `packed` writes it the way Word and "Save as PDF" do (PDF 1.5): every object without a stream
 * inside one compressed object stream, and a cross-reference stream instead of a trailer.
 */
export function pdf(
	lines: PdfTestLine[],
	opts: { flate?: boolean; packed?: boolean } = {}
): Uint8Array {
	const flate = opts.flate ?? true;
	const chars = new Set<string>();
	let content = 'q\n1 0 0 -1 0 792 cm\n';
	for (const line of lines) {
		const size = line.size ?? 12;
		for (const p of line.pieces) {
			for (const c of p.text) chars.add(c);
			// Text space flips back to upright inside the flipped page, like Skia's output.
			content += `BT\n/F1 ${size} Tf\n1 0 0 -1 ${p.x} ${line.y} Tm\n[<${hex(p.text)}>] TJ\nET\n`;
		}
	}
	content += 'Q\n';
	const cmap = [
		'/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
		'1 begincodespacerange <0000> <FFFF> endcodespacerange',
		`${chars.size} beginbfchar`,
		...[...chars].map((c) => `<${hex(c)}> <${hex(c)}>`),
		'endbfchar endcmap CMapName currentdict /CMap defineresource pop end end'
	].join('\n');

	const objs: string[] = [];
	const streams: Record<number, Buffer> = {};
	const add = (body: string, stream?: Buffer) => {
		objs.push(body);
		if (stream) streams[objs.length] = stream;
		return objs.length;
	};
	const contentBytes = flate ? deflateSync(Buffer.from(content, 'latin1')) : Buffer.from(content);
	const cmapBytes = deflateSync(Buffer.from(cmap, 'latin1'));
	add('<</Type /Catalog /Pages 2 0 R>>');
	add('<</Type /Pages /Kids [3 0 R] /Count 1>>');
	add(
		'<</Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources <</Font <</F1 5 0 R>>>> /Contents 4 0 R>>'
	);
	add(`<</Length ${contentBytes.length}${flate ? ' /Filter /FlateDecode' : ''}>>`, contentBytes);
	add(
		'<</Type /Font /Subtype /Type0 /BaseFont /AAAAAA+Placeholder /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 7 0 R>>'
	);
	add(
		`<</Type /Font /Subtype /CIDFontType2 /BaseFont /AAAAAA+Placeholder /DW ${WIDTH} /W [32 [250]]>>`
	);
	add(`<</Length ${cmapBytes.length} /Filter /FlateDecode>>`, cmapBytes);

	if (opts.packed) {
		const loose = objs.map((body, i) => ({ n: i + 1, body })).filter((o) => !streams[o.n]);
		let offset = 0;
		const index = loose
			.map((o) => {
				const at = offset;
				offset += o.body.length + 1;
				return `${o.n} ${at}`;
			})
			.join(' ');
		const packedBytes = deflateSync(
			Buffer.from(`${index}\n${loose.map((o) => o.body).join('\n')}\n`, 'latin1')
		);
		const out: Buffer[] = [Buffer.from('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
		const put = (n: number, dict: string, stream: Buffer) =>
			out.push(
				Buffer.from(`${n} 0 obj\n${dict} stream\n`, 'latin1'),
				stream,
				Buffer.from('\nendstream\nendobj\n', 'latin1')
			);
		objs.forEach((body, i) => {
			if (streams[i + 1]) put(i + 1, body, streams[i + 1]);
		});
		const stm = objs.length + 1;
		put(
			stm,
			`<</Type /ObjStm /N ${loose.length} /First ${index.length + 1} /Length ${packedBytes.length} /Filter /FlateDecode>>`,
			packedBytes
		);
		// The table itself is not read (objects are found by scanning); only its /Root is.
		put(
			stm + 1,
			`<</Type /XRef /Size ${stm + 2} /W [1 2 1] /Root 1 0 R /Length 0>>`,
			Buffer.alloc(0)
		);
		out.push(Buffer.from('startxref\n0\n%%EOF\n', 'latin1'));
		return new Uint8Array(Buffer.concat(out));
	}

	const parts: Buffer[] = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
	objs.forEach((body, i) => {
		const n = i + 1;
		const s = streams[n];
		parts.push(Buffer.from(`${n} 0 obj\n${body}${s ? ' stream\n' : '\nendobj\n'}`, 'latin1'));
		if (s) parts.push(s, Buffer.from('\nendstream\nendobj\n', 'latin1'));
	});
	parts.push(Buffer.from(`trailer\n<</Size ${objs.length + 1} /Root 1 0 R>>\n%%EOF\n`, 'latin1'));
	return new Uint8Array(Buffer.concat(parts));
}

/**
 * A PDF with a plain one-byte font and no ToUnicode map (what some "Print to PDF" drivers
 * write): the text is Windows-1252 bytes, with code 1 renamed to a bullet through /Differences.
 * Lines hold only letters, digits, spaces and those bytes (no brackets or backslashes).
 */
export function plainFontPdf(lines: string[]): Uint8Array {
	let content = '';
	lines.forEach((text, i) => {
		content += `BT\n/F1 12 Tf\n1 0 0 1 72 ${720 - i * 18} Tm\n(${text}) Tj\nET\n`;
	});
	const body = Buffer.from(content, 'latin1');
	const objs = [
		'<</Type /Catalog /Pages 2 0 R>>',
		'<</Type /Pages /Kids [3 0 R] /Count 1>>',
		'<</Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources <</Font <</F1 5 0 R>>>> /Contents 4 0 R>>',
		`<</Length ${body.length}>>`,
		'<</Type /Font /Subtype /TrueType /BaseFont /Placeholder /FirstChar 32 /LastChar 255 /Encoding <</Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [1 /bullet]>>>>'
	];
	const parts: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')];
	objs.forEach((o, i) => {
		if (i === 3)
			parts.push(
				Buffer.from(`4 0 obj\n${o} stream\n`, 'latin1'),
				body,
				Buffer.from('\nendstream\nendobj\n', 'latin1')
			);
		else parts.push(Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`, 'latin1'));
	});
	parts.push(Buffer.from('trailer\n<</Size 6 /Root 1 0 R>>\n%%EOF\n', 'latin1'));
	return new Uint8Array(Buffer.concat(parts));
}

/** A placeholder Contemporary order in the planner's layout. */
export const SAMPLE_PDF_ORDER: PdfTestLine[] = [
	{ y: 100, size: 15, pieces: [{ x: 213, text: 'Placeholder Church' }] },
	{ y: 127, pieces: [{ x: 193, text: 'Nov 22, 2026 | Contemporary Worship at 11' }] },
	{ y: 144, pieces: [{ x: 193, text: 'Pastor Sam & Pastor Pat' }] },
	{ y: 190, size: 10, pieces: [{ x: 518, text: '[Blocking]' }] },
	{
		y: 205,
		pieces: [
			{ x: 54, text: 'Welcome Video' },
			{ x: 420, text: '[On screens]' }
		]
	},
	{
		y: 231,
		pieces: [
			{ x: 54, text: 'Opening Song -' },
			{ x: 330, text: 'led by Worship Team, [Full Chancel]' }
		]
	},
	{ y: 258, pieces: [{ x: 72, text: '1. First Placeholder Song - C' }] },
	{ y: 275, pieces: [{ x: 108, text: '○ Verse 1, Chorus' }] },
	{
		y: 319,
		pieces: [
			{ x: 54, text: 'Opening Scripture & Prayer' },
			{ x: 380, text: 'Pastor Sam [Down Center Aisle]' }
		]
	},
	{
		y: 346,
		pieces: [
			{ x: 54, text: 'Songs of Worship -' },
			{ x: 330, text: 'led by Worship Team, [Full Chancel]' }
		]
	},
	{ y: 363, pieces: [{ x: 72, text: '2. Second Placeholder Song - D' }] },
	{ y: 396, pieces: [{ x: 72, text: '3. Third Placeholder Song- Ab' }] },
	{
		y: 484,
		pieces: [
			// The tab before "who" is a run of spaces, as in the real export.
			{ x: 54, text: 'Sermon - -Placeholder Title: Book 1:1-5' },
			{ x: 280, text: '      ' },
			{ x: 310, text: 'Pastor Pat  [Center Chancel]' }
		]
	},
	{
		y: 510,
		pieces: [
			{ x: 54, text: 'Sermon Meditation - Quiet instrumental' },
			{ x: 400, text: 'Jordan [Right Chancel]' }
		]
	},
	{
		y: 642,
		pieces: [
			{ x: 54, text: 'Blessing -' },
			{ x: 380, text: 'Pastor Sam [Down Center Aisle]' }
		]
	},
	{ y: 668, pieces: [{ x: 54, text: '…………………………………………' }] },
	{ y: 697, size: 11, pieces: [{ x: 148, text: 'REMINDER: placeholder notice.' }] },
	{ y: 743, size: 9, pieces: [{ x: 179, text: 'Worship Team: Sam, Pat, Jordan' }] }
];
