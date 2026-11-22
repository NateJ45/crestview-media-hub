// The guide AST (types.ts, what the reader renders) to an editor document and back.
// astToPm builds what the editor shows; pmToAst says what the reader will show for an editor
// document, so a save can be checked against it. Pure: no DOM.
import type { Mark, Node as PMNode } from 'prosemirror-model';
import type { Block, CalloutVariant, Inline } from '../types.js';
import { schema } from './schema.js';

const S = schema.nodes;
const M = schema.marks;

// ---- AST -> editor ----

/** Line breaks inside a paragraph show as spaces in the reader, so they are spaces here too. */
const flat = (s: string) => s.replace(/[ \t]*\n[ \t]*/g, ' ');

function inlineNodes(items: Inline[], marks: readonly Mark[] = []): PMNode[] {
	const out: PMNode[] = [];
	for (const i of items) {
		switch (i.t) {
			case 'text': {
				const text = flat(i.text);
				if (text) out.push(schema.text(text, marks));
				break;
			}
			case 'code':
				if (i.text) out.push(schema.text(flat(i.text), M.code.create().addToSet(marks)));
				break;
			case 'br':
				out.push(S.hard_break.create());
				break;
			case 'strong':
				out.push(...inlineNodes(i.children, M.strong.create().addToSet(marks)));
				break;
			case 'em':
				out.push(...inlineNodes(i.children, M.em.create().addToSet(marks)));
				break;
			case 'link':
				out.push(...inlineNodes(i.children, M.link.create({ href: i.href }).addToSet(marks)));
				break;
		}
	}
	return out;
}

/** Block content can never be empty in the editor: an empty box gets one empty paragraph. */
function blockNodes(blocks: Block[]): PMNode[] {
	const out = blocks.map(blockNode);
	return out.length ? out : [S.paragraph.create()];
}

const item = (blocks: Block[]) => S.list_item.create(null, blockNodes(blocks));

export function blockNode(b: Block): PMNode {
	switch (b.t) {
		case 'p':
			return S.paragraph.create(null, inlineNodes(b.children));
		case 'heading':
			return S.heading.create({ level: b.level }, inlineNodes(b.children));
		case 'list':
			return b.ordered
				? S.ordered_list.create({ start: b.start }, b.items.map(item))
				: S.bullet_list.create(null, b.items.map(item));
		case 'steps':
			return S.ordered_list.create({ start: 1 }, b.items.map(item));
		case 'callout':
			return S.callout.create({ variant: b.variant, title: b.title }, blockNodes(b.blocks));
		case 'details':
			return S.details.create({ summary: b.summary }, blockNodes(b.blocks));
		case 'quote':
			return S.blockquote.create(null, blockNodes(b.blocks));
		case 'image':
			return S.image.create({ src: b.src, alt: b.alt });
		case 'video':
			return S.video.create({ id: b.id });
		case 'code':
			return S.code_block.create({ lang: b.lang }, b.text ? schema.text(b.text) : null);
		case 'hr':
			return S.horizontal_rule.create();
		case 'table': {
			const cell = (type: typeof S.table_cell, c: Inline[], col: number) =>
				type.create({ align: b.align[col] ?? null }, inlineNodes(c));
			const rows = [
				S.table_row.create(
					null,
					b.header.map((c, i) => cell(S.table_header, c, i))
				),
				...b.rows.map((r) =>
					S.table_row.create(
						null,
						r.map((c, i) => cell(S.table_cell, c, i))
					)
				)
			];
			return S.table.create(null, rows);
		}
	}
}

export function docFromBlocks(blocks: Block[]): PMNode {
	return S.doc.create(null, blockNodes(blocks));
}

// ---- Editor -> AST (what the reader would show) ----

function inlineAst(node: PMNode): Inline[] {
	const out: Inline[] = [];
	node.forEach((child) => {
		if (child.type === S.hard_break) {
			out.push({ t: 'br' });
			return;
		}
		if (!child.isText) return;
		const text = child.text ?? '';
		let leaf: Inline = child.marks.some((m) => m.type === M.code)
			? { t: 'code', text }
			: { t: 'text', text };
		// Innermost first: em, strong, then the link outside (the schema order reversed).
		for (const m of [...child.marks].reverse()) {
			if (m.type === M.em) leaf = { t: 'em', children: [leaf] };
			else if (m.type === M.strong) leaf = { t: 'strong', children: [leaf] };
			else if (m.type === M.link) leaf = { t: 'link', href: m.attrs.href, children: [leaf] };
		}
		out.push(leaf);
	});
	return out;
}

function childBlocks(node: PMNode, inList: boolean): Block[] {
	const out: Block[] = [];
	node.forEach((c) => {
		const b = blockAst(c, inList);
		if (b) out.push(b);
	});
	return out;
}

/** inList: inside a list item or a quote, where a numbered list is a plain list, not Steps. */
export function blockAst(n: PMNode, inList = false): Block | null {
	switch (n.type) {
		case S.paragraph: {
			const children = inlineAst(n);
			return children.length ? { t: 'p', children } : null;
		}
		case S.heading:
			return { t: 'heading', level: n.attrs.level, id: '', children: inlineAst(n) };
		case S.bullet_list:
		case S.ordered_list: {
			const items: Block[][] = [];
			n.forEach((it) => items.push(childBlocks(it, true)));
			if (n.type === S.ordered_list && !inList) return { t: 'steps', items };
			return {
				t: 'list',
				ordered: n.type === S.ordered_list,
				start: n.type === S.ordered_list ? n.attrs.start : 1,
				items
			};
		}
		case S.callout:
			return {
				t: 'callout',
				variant: n.attrs.variant as CalloutVariant,
				title: n.attrs.title || null,
				blocks: childBlocks(n, inList)
			};
		case S.details:
			return { t: 'details', summary: n.attrs.summary, blocks: childBlocks(n, inList) };
		case S.blockquote:
			return { t: 'quote', blocks: childBlocks(n, true) };
		case S.image:
			return { t: 'image', src: n.attrs.src, alt: n.attrs.alt };
		case S.video:
			return { t: 'video', id: n.attrs.id };
		case S.code_block:
			return { t: 'code', lang: n.attrs.lang, text: n.textContent };
		case S.horizontal_rule:
			return { t: 'hr' };
		case S.table: {
			const rows: Inline[][][] = [];
			const align: ('left' | 'center' | 'right' | null)[] = [];
			n.forEach((row, _o, ri) => {
				const cells: Inline[][] = [];
				row.forEach((cell) => {
					if (ri === 0) align.push(cell.attrs.align ?? null);
					cells.push(inlineAst(cell));
				});
				rows.push(cells);
			});
			return { t: 'table', header: rows[0] ?? [], rows: rows.slice(1), align };
		}
		default:
			return null;
	}
}

export function blocksFromDoc(doc: PMNode): Block[] {
	return childBlocks(doc, false);
}
