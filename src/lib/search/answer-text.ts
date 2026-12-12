// The words of a search answer as a small, safe shape (docs/SEARCH.md "Answer first"). The model
// writes plain lines: a heading (`## Name`), a bullet (`- `), a numbered step (`1. `) or a
// paragraph, with **bold** for key terms. This file turns those lines into blocks the card
// draws as Svelte elements. Nothing here makes HTML: the card never uses `{@html}`.
//
// Shared by the server (types, the web source list) and the browser (the card), so it holds
// no server code.

/** One page the answer leaned on from the web, as the API's own citation named it. */
export interface WebRef {
	/** 1-based, in the order the answer first cited it. */
	n: number;
	title: string;
	/** Always http or https. */
	url: string;
	/** The site, like "example.com". */
	site: string;
}

export type LineKind = 'p' | 'h' | 'li' | 'ol';

/** One shown line of an answer. */
export interface AnswerLine {
	text: string;
	/** Numbers of the guide passages it came from. */
	sources: number[];
	kind?: LineKind;
	/** Numbers of the web sources (`WebRef.n`) it came from. */
	web?: number[];
	/** Said from general knowledge: no source, shown with a mark. */
	general?: boolean;
}

export const kindOf = (l: { kind?: LineKind }): LineKind => l.kind ?? 'p';

/** A piece of a line: plain words, or words in bold. */
export interface Part {
	text: string;
	bold: boolean;
}

/** Split `**bold**` out of a line. An unmatched `**` is dropped, never shown. */
export function inlineParts(text: string): Part[] {
	const parts: Part[] = [];
	const bits = text.split('**');
	// An odd number of markers leaves the last bold run open: show it plain.
	const closed = bits.length % 2 === 1;
	bits.forEach((bit, i) => {
		if (!bit) return;
		const bold = i % 2 === 1 && (closed || i < bits.length - 1);
		parts.push({ text: bit, bold });
	});
	return parts;
}

/** The words of a line with the bold marks taken off. */
export const plainOf = (text: string) => text.replaceAll('**', '');

export type Block<T extends AnswerLine = AnswerLine> =
	| { type: 'h'; lines: [T] }
	| { type: 'p'; lines: [T] }
	| { type: 'ul'; lines: T[] }
	| { type: 'ol'; lines: T[] };

/** Group lines into the blocks they are drawn as: a run of bullets is one list. */
export function blocksOf<T extends AnswerLine>(lines: readonly T[]): Block<T>[] {
	const out: Block<T>[] = [];
	for (const l of lines) {
		const k = kindOf(l);
		const last = out.at(-1);
		if (k === 'li' || k === 'ol') {
			const type = k === 'li' ? 'ul' : 'ol';
			if (last && last.type === type) last.lines.push(l);
			else out.push({ type, lines: [l] } as Block<T>);
		} else out.push({ type: k, lines: [l] } as Block<T>);
	}
	return out;
}

/** The answer as plain words, for the next follow-up's context. */
export const answerText = (lines: readonly AnswerLine[]) =>
	lines
		.map((l) => plainOf(l.text))
		.join(' ')
		.replace(/\s+/g, ' ')
		.trim();

/** The site of an address, without "www.". '' when it is not a web address. */
export function siteOf(url: string): string {
	try {
		const u = new URL(url);
		if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
		return u.hostname.replace(/^www\./, '');
	} catch {
		return '';
	}
}
