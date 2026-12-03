// The planner's document as a page to read (docs/DESIGN.md "The planner's document"), built from
// the stored text's lines (worship-text.ts `docParts`). Only the drawing changes: every word is
// kept, in order, and nothing is reworded. What it adds is shape:
//
// - the lines above the first heading are the document's title block (date, service, sermon);
// - a line in capitals starts a section, with the item kind's icon and colour (`kindOf`, as on
//   the run sheet), what is sung or said and who leads it beside it;
// - lines between gaps are a stanza; a line a PDF wrapped mid-sentence (no closing punctuation,
//   the next line starting in lower case) is joined to it again, so a reading flows;
// - "Leader:", "All:" or a reader's name before a colon is drawn as the speaker;
// - a lone page number is a page break;
// - a Word table keeps its first row as the column names and drops columns that are empty in
//   every row below it (the blocking chart's unused Camera and Audio).
import { kindOf } from './worship.js';
import { docParts } from './worship-text.js';
import type { ItemKind } from './content/order.js';

export interface DocLine {
	/** "Leader", "All", "Adley": the words before the colon, when the line starts with one. */
	speaker?: string;
	/** The rest of the line (the whole line when there is no speaker). */
	text: string;
}

export interface DocHeading {
	/** As written, in capitals, without a trailing dash or colon. */
	text: string;
	/** What is sung or said, when the line names it. */
	title: string;
	/** Who leads it, when the line names them (always the last piece). */
	who: string;
	kind: ItemKind;
}

export type DocBody =
	| { type: 'stanza'; lines: DocLine[] }
	/** A line whose pieces sat a wide gap apart, not a heading. */
	| { type: 'row'; parts: string[] }
	| { type: 'table'; head: string[]; rows: string[][]; kinds: boolean }
	| { type: 'page'; n: string };

export interface DocSection {
	heading?: DocHeading;
	blocks: DocBody[];
}

export interface DocShape {
	/** The title block: two or more plain lines before anything else. Only with `lead`. */
	masthead: string[];
	sections: DocSection[];
}

const SPEAKER = /^([A-Z][A-Za-z'’.-]*(?: [A-Z][A-Za-z'’.-]*){0,2}):\s*(.*)$/;
const PAGE = /^\d{1,2}$/;

/** "Adley: Jesus said" → speaker and words. A time ("11:00") or a long label is not a speaker. */
export function speakerOf(line: string): DocLine {
	const m = SPEAKER.exec(line);
	if (!m || m[1].length > 24) return { text: line };
	return { speaker: m[1], text: m[2] };
}

/** A PDF wrapped this line: the one before has no closing mark and this starts in lower case. */
const continues = (prev: string, next: string) =>
	!/[.,;:!?"”’)\]]$/.test(prev.trim()) && /^[a-z]/.test(next.trim());

/** Columns empty in every row under the names are dropped; the names row itself is kept. */
function tableOf(rows: string[][]): Extract<DocBody, { type: 'table' }> {
	const [first, ...rest] = rows;
	if (!rest.length) return { type: 'table', head: [], rows: [first], kinds: false };
	const keep = first.map((_, i) => i).filter((i) => rest.some((r) => r[i]?.trim()));
	const head = keep.map((i) => first[i] ?? '');
	return {
		type: 'table',
		head,
		rows: rest.map((r) => keep.map((i) => r[i] ?? '')),
		kinds: /^what$/i.test(head[0]?.trim() ?? '')
	};
}

function headingOf(parts: string[]): DocHeading {
	const text = parts[0].replace(/\s*[-–—:]+\s*$/, '');
	const who = parts.length > 1 ? parts[parts.length - 1] : '';
	const title = parts.slice(1, -1).join(' · ');
	return { text, title, who, kind: kindOf(text) };
}

/** The stored text as a title block and sections. `lead` = the whole document (not one item). */
export function docShape(text: string, { lead = false } = {}): DocShape {
	const parts = docParts(text);
	const masthead: string[] = [];
	let at = 0;
	while (parts[at]?.type === 'gap') at++;
	if (lead) {
		let end = at;
		while (true) {
			const p = parts[end];
			if (p?.type !== 'line' || p.heading || p.parts.length > 1 || PAGE.test(p.parts[0])) break;
			end++;
		}
		const next = parts[end];
		if (end - at >= 2 && (!next || next.type !== 'line')) {
			for (let i = at; i < end; i++) masthead.push((parts[i] as { parts: string[] }).parts[0]);
			at = end;
		}
	}

	const sections: DocSection[] = [{ blocks: [] }];
	let stanza: DocLine[] | null = null;
	const body = () => sections[sections.length - 1].blocks;
	const close = () => {
		if (stanza?.length) body().push({ type: 'stanza', lines: stanza });
		stanza = null;
	};

	for (const p of parts.slice(at)) {
		if (p.type === 'gap') {
			close();
			continue;
		}
		if (p.type === 'table') {
			close();
			body().push(tableOf(p.rows));
			continue;
		}
		if (p.heading) {
			close();
			sections.push({ heading: headingOf(p.parts), blocks: [] });
			continue;
		}
		if (p.parts.length > 1) {
			close();
			body().push({ type: 'row', parts: p.parts });
			continue;
		}
		const line = p.parts[0];
		if (PAGE.test(line)) {
			close();
			body().push({ type: 'page', n: line });
			continue;
		}
		stanza ??= [];
		const last = stanza[stanza.length - 1];
		if (last && continues(last.text, line)) last.text = `${last.text} ${line.trim()}`;
		else stanza.push(speakerOf(line));
	}
	close();
	return { masthead, sections: sections.filter((s) => s.heading || s.blocks.length) };
}
