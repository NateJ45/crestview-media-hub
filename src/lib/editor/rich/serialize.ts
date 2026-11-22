// An editor document back to wiki Markdown, in one plain house style (the same dialect the
// reader and the old toolbar use: "##" headings, "-" lists, "1." steps, "> [!tip]" boxes,
// "<details>" sections, GFM tables). roundtrip.ts only uses this for blocks someone changed;
// untouched blocks keep the exact text they were written with.
import type { Mark, Node as PMNode } from 'prosemirror-model';
import { schema } from './schema.js';

const S = schema.nodes;
const M = schema.marks;

// ---- Inline ----

/** Characters that mean something to Markdown anywhere in a line. */
const ESCAPE = /[\\`*_[\]~|]/g;

function escapeText(s: string, where: 'block' | 'cell' | 'heading'): string {
	let out = s
		.replace(ESCAPE, (c) => '\\' + c)
		// Entities stay text: "&lt;" typed by someone must not turn into "<".
		.replace(/&(?=#?[a-zA-Z0-9]+;)/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		// Web and email addresses typed as plain words stay plain words.
		.replace(/\b(https?|ftp):\/\//gi, (m) => m.replace(':', '\\:'))
		.replace(/\bwww\./gi, (m) => m.slice(0, 3) + '\\.')
		.replace(/@/g, '\\@');
	if (where === 'heading') out = out.replace(/#+\s*$/, (m) => '\\' + m);
	return out;
}

/** What could start a block if it began a line: "# ", "- ", "+ ", "1. ", "=", "#". */
function guardLineStart(s: string): string {
	return s
		.replace(/^(\s*)([#=+-])/, '$1\\$2')
		.replace(/^(\s*)(\d+)([.)])/, '$1$2\\$3')
		.replace(/^( {4,})/, '');
}

/** Marks in the order they open: a link outside bold, bold outside italic, code innermost. */
const ORDER = [M.link, M.strong, M.em];
const rank = (m: Mark) => ORDER.indexOf(m.type);
const isStars = (m: Mark) => m.type === M.strong || m.type === M.em;

/** Inline content with the fewest marks: a mark that carries on stays open (the usual
 *  ProseMirror approach), and spaces at the edge of bold or italic go outside the stars,
 *  where Markdown needs them. */
function inlineMd(parent: PMNode, where: 'block' | 'cell' | 'heading'): string {
	let out = '';
	const open: Mark[] = [];
	const close = (m: Mark) => {
		if (m.type === M.link) {
			out += `](${linkDest(m.attrs.href)})`;
			return;
		}
		const ws = /\s*$/.exec(out)?.[0] ?? '';
		out = out.slice(0, out.length - ws.length) + (m.type === M.strong ? '**' : '*') + ws;
	};
	parent.forEach((n) => {
		const brk = n.type === S.hard_break;
		let text = brk ? '' : (n.text ?? '');
		const code = n.marks.some((m) => m.type === M.code);
		const blank = !brk && !code && !text.trim();
		const want = n.marks
			.filter((m) => m.type !== M.code && !(blank && isStars(m)))
			.sort((a, b) => rank(a) - rank(b));
		// Close from the top until everything still open is still wanted.
		let keep = 0;
		while (keep < open.length && want.some((m) => m.eq(open[keep]))) keep++;
		while (open.length > keep) close(open.pop() as Mark);
		for (const m of want) {
			if (open.some((o) => o.eq(m))) continue;
			if (!brk && !code && isStars(m)) {
				const ws = /^\s*/.exec(text)?.[0] ?? '';
				out += ws;
				text = text.slice(ws.length);
			}
			out += m.type === M.link ? '[' : m.type === M.strong ? '**' : '*';
			open.push(m);
		}
		if (brk) out += where === 'block' ? '\\\n' : '<br>';
		else if (code) out += codeSpan(text);
		else out += escapeText(text, where);
	});
	while (open.length) close(open.pop() as Mark);
	return out;
}

function codeSpan(text: string): string {
	const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((m) => m.length));
	const fence = '`'.repeat(longest + 1);
	const pad = /^`|`$/.test(text) || /^ .* $/.test(text) ? ' ' : '';
	return `${fence}${pad}${text}${pad}${fence}`;
}

function linkDest(href: string): string {
	if (/[\s()<>]/.test(href)) return `<${href.replace(/[<>]/g, encodeURIComponent)}>`;
	return href;
}

// ---- Blocks ----

const indent = (text: string, first: string, rest: string) =>
	text
		.split('\n')
		.map((line, i) => (i === 0 ? first + line : line ? rest + line : line))
		.join('\n');

const quoteLines = (text: string) =>
	text
		.split('\n')
		.map((l) => (l ? `> ${l}` : '>'))
		.join('\n');

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Blocks joined with blank lines. Two lists of one kind side by side get different markers,
 *  or Markdown would read them as one list. `before` is the block just above, if any. */
export function nodesMd(nodes: readonly PMNode[], before: PMNode | null = null): string {
	const parts: string[] = [];
	let prev = before;
	let alt = false;
	for (const child of nodes) {
		const sameList =
			prev &&
			prev.type === child.type &&
			(child.type === S.bullet_list || child.type === S.ordered_list);
		alt = sameList ? !alt : false;
		const md = blockMd(child, alt);
		prev = child;
		if (md) parts.push(md);
	}
	return parts.join('\n\n');
}

const kids = (parent: PMNode) => {
	const out: PMNode[] = [];
	parent.forEach((c) => out.push(c));
	return out;
};

export const blocksMd = (parent: PMNode) => nodesMd(kids(parent));

function itemsMd(list: PMNode, alt: boolean): string {
	const ordered = list.type === S.ordered_list;
	let n = ordered ? (list.attrs.start as number) : 0;
	let loose = false;
	list.forEach((it) =>
		it.forEach((c) => {
			if (c.type === S.video) loose = true;
		})
	);
	const items: string[] = [];
	list.forEach((it) => {
		const marker = ordered ? `${n++}${alt ? ')' : '.'} ` : alt ? '* ' : '- ';
		const body = blocksMd(it);
		items.push(body ? indent(body, marker, ' '.repeat(marker.length)) : marker.trimEnd());
	});
	return items.join(loose ? '\n\n' : '\n');
}

export function blockMd(n: PMNode, alt = false): string {
	switch (n.type) {
		case S.paragraph:
			return inlineMd(n, 'block').split('\n').map(guardLineStart).join('\n');
		case S.heading: {
			const text = inlineMd(n, 'heading').replace(/^#/, '\\#');
			return `${'#'.repeat(n.attrs.level)} ${text}`.trimEnd();
		}
		case S.bullet_list:
		case S.ordered_list:
			return itemsMd(n, alt);
		case S.callout: {
			const head = `[!${n.attrs.variant}]` + (n.attrs.title ? ` ${n.attrs.title}` : '');
			const body = blocksMd(n);
			return quoteLines(body ? `${head}\n${body}` : head);
		}
		case S.details: {
			const body = blocksMd(n);
			const summary = `<details><summary>${escHtml(n.attrs.summary)}</summary>`;
			return body ? `${summary}\n\n${body}\n\n</details>` : `${summary}\n\n</details>`;
		}
		case S.blockquote: {
			const body = blocksMd(n);
			return body ? quoteLines(body) : '';
		}
		case S.image: {
			const alt = (n.attrs.alt as string).replace(/[\\[\]]/g, (c) => '\\' + c);
			return `![${alt}](${linkDest(n.attrs.src)})`;
		}
		case S.video:
			return `https://www.youtube.com/watch?v=${n.attrs.id}`;
		case S.code_block: {
			const text = n.textContent;
			const longest = Math.max(2, ...(text.match(/`{3,}/g) ?? []).map((m) => m.length));
			const fence = '`'.repeat(longest + 1);
			return `${fence}${n.attrs.lang ?? ''}\n${text}\n${fence}`;
		}
		case S.horizontal_rule:
			return '---';
		case S.table:
			return tableMd(n);
		default:
			return '';
	}
}

function tableMd(table: PMNode): string {
	const rows: string[][] = [];
	const align: (string | null)[] = [];
	table.forEach((row, _o, ri) => {
		const cells: string[] = [];
		row.forEach((cell) => {
			if (ri === 0) align.push(cell.attrs.align ?? null);
			cells.push(inlineMd(cell, 'cell').replace(/\n/g, ' ').trim());
		});
		rows.push(cells);
	});
	if (!rows.length) return '';
	const width = Math.max(...rows.map((r) => r.length));
	const line = (cells: string[]) =>
		'|' +
		Array.from({ length: width }, (_, i) => (cells[i] ? ` ${cells[i]} ` : ' ')).join('|') +
		'|';
	const rule = Array.from({ length: width }, (_, i) => {
		const a = align[i];
		return a === 'center' ? ':---:' : a === 'right' ? '---:' : a === 'left' ? ':---' : '---';
	});
	return [line(rows[0]), '|' + rule.join('|') + '|', ...rows.slice(1).map(line)].join('\n');
}

/** The whole document in the house style. */
export function docToMarkdown(doc: PMNode): string {
	return blocksMd(doc);
}
