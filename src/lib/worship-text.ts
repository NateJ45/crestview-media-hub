// The full words of a worship document, in reading order (2026-12-02). Kept beside the run of
// service read from it (worship_docs.text), so the planner's document is always on the order
// page whatever the item reader makes of it: the run of service is an extra, never the gate.
//
// The text is plain: one line per line of the page (or paragraph of the Word file), a tab
// between pieces a wide gap apart (a heading and who leads it) and an empty line where the
// document leaves a gap. A row of a Word table is a line that STARTS with a tab, then its cells
// with a tab between them, empty cells kept, so the columns can be drawn in line again.
// Nothing is added, reworded or left out, and it is always drawn as text.

/** The most text kept for one file. An order of worship is a few thousand characters. */
export const TEXT_LIMIT = 200_000;

/** One line of a PDF page, as server/pdf-text.ts gives it. */
export interface TextLine {
	page: number;
	/** Baseline, in points from the page's top. */
	y: number;
	size: number;
	segments: string[];
}

/** One paragraph or table of a Word file, as server/docx.ts gives it. */
export type TextBlock =
	{ type: 'p'; text: string; align: string } | { type: 'table'; rows: string[][] };

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** A line's pieces, tidied, with a tab between them. */
const pieces = (parts: string[]) => parts.map(squash).filter(Boolean).join('\t');

/** Fold runs of empty lines into one and cap the length. Null when nothing readable is left. */
function finish(lines: string[]): string | null {
	const out: string[] = [];
	for (const line of lines) {
		if (!line && (!out.length || !out[out.length - 1])) continue;
		out.push(line);
	}
	while (out.length && !out[out.length - 1]) out.pop();
	const text = out.join('\n').slice(0, TEXT_LIMIT);
	return readable(text) ? text : null;
}

/**
 * Is this real text? A scanned page gives nothing, and a font with no map gives a run of odd
 * characters: neither is worth showing, so the page shows the file itself instead.
 */
export function readable(text: string): boolean {
	const ink = text.replace(/\s+/g, '');
	if (ink.length < 20) return false;
	const plain = ink.match(/[A-Za-z0-9.,;:!?'"()[\]&/\-‐-‧À-ɏ]/g)?.length ?? 0;
	const letters = ink.match(/[A-Za-z]/g)?.length ?? 0;
	return plain / ink.length >= 0.85 && letters / ink.length >= 0.5;
}

/** A PDF's lines as text: an empty line at a new page or a gap wider than a line and a half. */
export function pdfText(lines: TextLine[]): string | null {
	const out: string[] = [];
	let prev: TextLine | null = null;
	for (const l of lines) {
		if (prev && (l.page !== prev.page || l.y - prev.y > Math.max(l.size, prev.size) * 1.9))
			out.push('');
		out.push(pieces(l.segments));
		prev = l;
	}
	return finish(out);
}

/** A Word file's paragraphs and tables as text: a table row is one line, tab first, cells tabbed. */
export function docxText(blocks: TextBlock[]): string | null {
	const out: string[] = [];
	for (const b of blocks) {
		if (b.type === 'p') out.push(...b.text.split('\n').map((l) => pieces(l.split('\t'))));
		else {
			out.push('');
			for (const row of b.rows) {
				const cells = row.map(squash);
				while (cells.length && !cells[cells.length - 1]) cells.pop();
				if (cells.length) out.push('\t' + cells.join('\t'));
			}
			out.push('');
		}
	}
	return finish(out);
}

/** A piece of a document for the page. */
export type DocPart =
	| { type: 'gap' }
	/** One line: its pieces, and whether it reads as a heading (capitals only). */
	| { type: 'line'; parts: string[]; heading: boolean }
	/** Rows of a table, every row padded to the same number of cells. */
	| { type: 'table'; cols: number; rows: string[][] };

/** Capitals only ("CALL TO WORSHIP (From Psalm 1)"): drawn heavier. Never used to make an item. */
const isHeading = (s: string) => /[A-Z]{3}/.test(s) && !/[a-z]/.test(s.replace(/\([^)]*\)/g, ''));

/** The stored text as lines, gaps and tables for the page. */
export function docParts(text: string): DocPart[] {
	const out: DocPart[] = [];
	for (const line of text.split('\n')) {
		if (line.startsWith('\t')) {
			const cells = line.slice(1).split('\t');
			const last = out[out.length - 1];
			if (last?.type === 'table') last.rows.push(cells);
			else out.push({ type: 'table', cols: 0, rows: [cells] });
			continue;
		}
		const parts = line.split('\t').filter(Boolean);
		if (!parts.length) out.push({ type: 'gap' });
		else out.push({ type: 'line', parts, heading: isHeading(parts[0]) });
	}
	for (const p of out) {
		if (p.type !== 'table') continue;
		p.cols = Math.max(...p.rows.map((r) => r.length));
		p.rows = p.rows.map((r) => [...r, ...Array<string>(p.cols - r.length).fill('')]);
	}
	return out;
}
