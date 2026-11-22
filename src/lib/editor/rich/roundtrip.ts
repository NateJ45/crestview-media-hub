// Loading a guide's Markdown into the formatted editor and saving it back without losing or
// changing anything.
//
// How: the page is lexed once (the same marked lexer the reader uses) and cut into stretches
// of source, each with the editor blocks it became. ProseMirror keeps an untouched block as the
// very same object after any edit elsewhere, so on save every stretch whose blocks are all
// still there, in order, is written back byte for byte; only blocks someone changed or added
// are written fresh in the house style (serialize.ts). Open a guide, change nothing, save:
// the Markdown is identical.
//
// Before the editor shows a page, `loadMarkdown` also proves that writing every block fresh
// would read the same in the reader (`sameReading`). If it would not, the page opens in
// Markdown instead (`safe: false`), so nothing is ever lost to the formatted view.
import { Lexer, type Token } from 'marked';
import type { Node as PMNode } from 'prosemirror-model';
import { blocksFromTokens, parseWiki } from '../markdown.js';
import type { Block, Inline } from '../types.js';
import { blockNode, blocksFromDoc } from './doc.js';
import { schema } from './schema.js';
import { nodesMd } from './serialize.js';

interface Stretch {
	nodes: PMNode[];
	raw: string;
}

export interface Loaded {
	doc: PMNode;
	/** The source before the first block (usually empty). */
	lead: string;
	/** Keyed by each stretch's first block. */
	stretches: Map<PMNode, Stretch>;
	/** True when the formatted editor can show this page without changing what readers see. */
	safe: boolean;
	/** Why not, in words, when `safe` is false. */
	problem: string | null;
}

/** Top-level tokens grouped so each group stands alone: an open <details> runs to its close. */
function groupTokens(tokens: Token[]): Token[][] {
	const out: Token[][] = [];
	let cur: Token[] = [];
	let depth = 0;
	for (const tok of tokens) {
		cur.push(tok);
		if (tok.type === 'html') {
			const raw = tok.raw.toLowerCase();
			depth += (raw.match(/<details\b/g) ?? []).length;
			depth -= (raw.match(/<\/details\s*>/g) ?? []).length;
			if (depth < 0) depth = 0;
		}
		if (depth === 0) {
			out.push(cur);
			cur = [];
		}
	}
	if (cur.length) out.push(cur);
	return out;
}

export function loadMarkdown(source: string): Loaded {
	const md = source.replace(/\r\n?/g, '\n');
	const tokens = Lexer.lex(md, { gfm: true });
	const stretches = new Map<PMNode, Stretch>();
	const nodes: PMNode[] = [];
	let lead = '';
	let last: Stretch | null = null;
	for (const group of groupTokens(tokens)) {
		const raw = group.map((t) => t.raw).join('');
		const made = blocksFromTokens(group).map(blockNode);
		if (!made.length) {
			// Blank lines (and link definitions) ride along with the block above them.
			if (last) last.raw += raw;
			else lead += raw;
			continue;
		}
		last = { nodes: made, raw };
		stretches.set(made[0], last);
		nodes.push(...made);
	}
	const doc = schema.nodes.doc.create(
		null,
		nodes.length ? nodes : [schema.nodes.paragraph.create()]
	);

	// The stretches must add up to the page exactly, or byte-for-byte saving cannot be promised.
	let rebuilt = lead;
	for (const n of nodes) rebuilt += stretches.get(n)?.raw ?? '';
	let problem: string | null = null;
	const reader = parseWiki(md).blocks;
	if (rebuilt !== md) problem = 'the page could not be split into blocks exactly';
	else if (!sameReading(reader, blocksFromDoc(doc)))
		problem = 'the formatted view would show the page differently';
	else if (!sameReading(reader, parseWiki(nodesMd(nodes)).blocks))
		problem = 'part of the page would not save back the same way';
	return { doc, lead, stretches, safe: !problem, problem };
}

/** The Markdown for the editor's document: untouched stretches exactly as written. */
export function saveMarkdown(loaded: Pick<Loaded, 'lead' | 'stretches'>, doc: PMNode): string {
	const kids: PMNode[] = [];
	doc.forEach((c) => kids.push(c));
	let out = loaded.lead;
	let fresh = false;
	let i = 0;
	const intact = (at: number) => {
		const s = loaded.stretches.get(kids[at]);
		return s && s.nodes.every((n, k) => kids[at + k] === n) ? s : null;
	};
	while (i < kids.length) {
		const s = intact(i);
		if (s) {
			if (fresh) out += '\n\n';
			out += s.raw;
			i += s.nodes.length;
			fresh = false;
			continue;
		}
		let j = i + 1;
		while (j < kids.length && !intact(j)) j++;
		const md = nodesMd(kids.slice(i, j), i > 0 ? kids[i - 1] : null);
		i = j;
		if (!md) continue;
		out = out.trim() ? out.replace(/\s+$/, '') + '\n\n' : '';
		out += md;
		fresh = true;
	}
	return out;
}

/** Markdown for a document with no source behind it (every block written fresh). */
export const freshMarkdown = (doc: PMNode) => saveMarkdown({ lead: '', stretches: new Map() }, doc);

// ---- "Reads the same" ----
//
// Two block lists read the same when the reader would show the same words, with the same
// bold, italic, code and links, in the same blocks. Differences that cannot be seen are
// ignored: runs of spaces and line breaks inside a paragraph (the browser shows one space),
// the nesting order of bold inside a link or a link inside bold, heading anchors (made from
// the words), and empty paragraphs.

/** Between mark names (a link's address can hold spaces, never a control character). */
const SEP = String.fromCharCode(1);

type Seg = { s: string; m: string } | { br: true };

function segs(items: Inline[], marks: string[], out: Seg[]): Seg[] {
	for (const i of items) {
		switch (i.t) {
			case 'text':
				out.push({ s: i.text, m: [...marks].sort().join(SEP) });
				break;
			case 'code':
				out.push({ s: i.text, m: [...marks, 'code'].sort().join(SEP) });
				break;
			case 'br':
				out.push({ br: true });
				break;
			case 'strong':
				segs(i.children, [...marks, 'strong'], out);
				break;
			case 'em':
				segs(i.children, [...marks, 'em'], out);
				break;
			case 'link':
				segs(i.children, [...marks, `link:${i.href}`], out);
				break;
		}
	}
	return out;
}

function normInline(items: Inline[]): Seg[] {
	// A space at the edge of bold or italic looks the same outside it: peel it off.
	const plainer = (m: string) =>
		m
			.split(SEP)
			.filter((x) => x && x !== 'strong' && x !== 'em')
			.join(SEP);
	const peeled: Seg[] = [];
	for (const g of segs(items, [], [])) {
		if (!('s' in g) || !g.m.split(SEP).some((x) => x === 'strong' || x === 'em')) {
			peeled.push(g);
			continue;
		}
		const lead = /^\s*/.exec(g.s)?.[0] ?? '';
		const core = g.s.slice(lead.length).trimEnd();
		const trail = g.s.slice(lead.length + core.length);
		if (lead) peeled.push({ s: lead, m: plainer(g.m) });
		if (core) peeled.push({ s: core, m: g.m });
		if (trail) peeled.push({ s: trail, m: plainer(g.m) });
	}
	const merged: Seg[] = [];
	for (const g of peeled) {
		const prev = merged[merged.length - 1];
		if ('s' in g && prev && 's' in prev && prev.m === g.m) prev.s += g.s;
		else merged.push('s' in g ? { ...g } : g);
	}
	const out: Seg[] = [];
	merged.forEach((g, i) => {
		if (!('s' in g)) return void out.push(g);
		let s = g.s.replace(/\s+/g, ' ');
		const before = merged[i - 1];
		const after = merged[i + 1];
		if (!before || !('s' in before)) s = s.replace(/^ /, '');
		if (!after || !('s' in after)) s = s.replace(/ $/, '');
		if (s) out.push({ s, m: g.m });
	});
	// Trim again across segments (a space can sit at the edge of a bold run).
	return out;
}

function normBlocks(blocks: Block[]): unknown[] {
	const out: unknown[] = [];
	for (const b of blocks) {
		switch (b.t) {
			case 'p': {
				const c = normInline(b.children);
				if (c.length) out.push({ t: 'p', c });
				break;
			}
			case 'heading':
				out.push({ t: 'h', l: b.level, c: normInline(b.children) });
				break;
			case 'list':
				out.push({
					t: 'list',
					o: b.ordered,
					s: b.ordered ? b.start : 1,
					i: b.items.map(normBlocks)
				});
				break;
			case 'steps':
				out.push({ t: 'steps', i: b.items.map(normBlocks) });
				break;
			case 'callout':
				out.push({
					t: 'callout',
					v: b.variant,
					title: b.title?.trim() || null,
					b: normBlocks(b.blocks)
				});
				break;
			case 'details':
				out.push({
					t: 'details',
					s: b.summary.replace(/\s+/g, ' ').trim(),
					b: normBlocks(b.blocks)
				});
				break;
			case 'quote':
				out.push({ t: 'quote', b: normBlocks(b.blocks) });
				break;
			case 'table':
				out.push({
					t: 'table',
					h: b.header.map(normInline),
					r: b.rows.map((r) => r.map(normInline)),
					a: b.align.map((a) => a ?? null)
				});
				break;
			default:
				out.push(b);
		}
	}
	return out;
}

/** Normalised form, for tests that want to show where two versions part. */
export const readingOf = (blocks: Block[]) => normBlocks(blocks);

export function sameReading(a: Block[], b: Block[]): boolean {
	return JSON.stringify(normBlocks(a)) === JSON.stringify(normBlocks(b));
}

/** Check a save before it happens: the Markdown must read exactly like the editor's document. */
export function savesFaithfully(doc: PMNode, md: string): boolean {
	return sameReading(blocksFromDoc(doc), parseWiki(md).blocks);
}
