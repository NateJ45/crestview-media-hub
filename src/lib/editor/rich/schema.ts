// The ProseMirror schema for the formatted guide editor. One node per construct the wiki
// Markdown has (see markdown.ts and types.ts): Markdown stays the stored format, this is only
// the shape the editor holds while someone types. Pure: no DOM, so tests run it in Node.
import { Schema, type DOMOutputSpec, type NodeSpec } from 'prosemirror-model';
import { tableNodes } from 'prosemirror-tables';

const CALLOUTS = ['tip', 'warning', 'fix', 'note'];

const nodes: Record<string, NodeSpec> = {
	doc: { content: 'block+' },
	paragraph: {
		content: 'inline*',
		group: 'block',
		parseDOM: [{ tag: 'p' }],
		toDOM: (): DOMOutputSpec => ['p', 0]
	},
	heading: {
		attrs: { level: { default: 2 } },
		content: 'inline*',
		group: 'block',
		defining: true,
		parseDOM: [
			{ tag: 'h1', attrs: { level: 2 } },
			{ tag: 'h2', attrs: { level: 2 } },
			{ tag: 'h3', attrs: { level: 3 } },
			{ tag: 'h4', attrs: { level: 4 } },
			{ tag: 'h5', attrs: { level: 4 } },
			{ tag: 'h6', attrs: { level: 4 } }
		],
		toDOM: (n): DOMOutputSpec => ['h' + n.attrs.level, 0]
	},
	bullet_list: {
		content: 'list_item+',
		group: 'block',
		parseDOM: [{ tag: 'ul' }],
		toDOM: (): DOMOutputSpec => ['ul', 0]
	},
	/** A numbered list. At the top of the page (or in a box) the reader shows it as Steps. */
	ordered_list: {
		attrs: { start: { default: 1 } },
		content: 'list_item+',
		group: 'block',
		parseDOM: [
			{
				tag: 'ol',
				getAttrs: (d) => ({ start: Number((d as HTMLElement).getAttribute('start')) || 1 })
			}
		],
		toDOM: (n): DOMOutputSpec =>
			n.attrs.start === 1 ? ['ol', 0] : ['ol', { start: n.attrs.start }, 0]
	},
	list_item: {
		content: 'block+',
		defining: true,
		parseDOM: [{ tag: 'li' }],
		toDOM: (): DOMOutputSpec => ['li', 0]
	},
	/** Tip, Careful (warning), If this goes wrong (fix) and Note boxes. */
	callout: {
		attrs: { variant: { default: 'tip' }, title: { default: null } },
		content: 'block+',
		group: 'block',
		defining: true,
		parseDOM: [
			{
				tag: 'aside[data-callout]',
				getAttrs: (d) => {
					const v = (d as HTMLElement).getAttribute('data-callout') ?? 'tip';
					return { variant: CALLOUTS.includes(v) ? v : 'tip', title: null };
				}
			}
		],
		toDOM: (n): DOMOutputSpec => [
			'aside',
			{ 'data-callout': n.attrs.variant, class: `rx-callout ${n.attrs.variant}` },
			0
		]
	},
	/** An expandable section ("<details>" in the Markdown). */
	details: {
		attrs: { summary: { default: 'More' } },
		content: 'block+',
		group: 'block',
		defining: true,
		parseDOM: [
			{
				tag: 'details',
				getAttrs: (d) => ({
					summary: (d as HTMLElement).querySelector('summary')?.textContent?.trim() || 'More'
				}),
				contentElement: (d) => {
					const s = (d as HTMLElement).querySelector('summary');
					s?.remove();
					return d as HTMLElement;
				}
			}
		],
		toDOM: (): DOMOutputSpec => ['div', { class: 'rx-details' }, 0]
	},
	blockquote: {
		content: 'block+',
		group: 'block',
		defining: true,
		parseDOM: [{ tag: 'blockquote' }],
		toDOM: (): DOMOutputSpec => ['blockquote', 0]
	},
	image: {
		attrs: { src: {}, alt: { default: '' } },
		group: 'block',
		atom: true,
		draggable: true,
		parseDOM: [
			{
				tag: 'img[src]',
				getAttrs: (d) => ({
					src: (d as HTMLElement).getAttribute('src'),
					alt: (d as HTMLElement).getAttribute('alt') ?? ''
				})
			}
		],
		toDOM: (n): DOMOutputSpec => ['img', { src: n.attrs.src, alt: n.attrs.alt }]
	},
	video: {
		attrs: { id: {} },
		group: 'block',
		atom: true,
		draggable: true,
		toDOM: (n): DOMOutputSpec => ['div', { class: 'rx-video', 'data-id': n.attrs.id }]
	},
	code_block: {
		attrs: { lang: { default: '' } },
		content: 'text*',
		marks: '',
		group: 'block',
		code: true,
		defining: true,
		parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }],
		toDOM: (): DOMOutputSpec => ['pre', ['code', 0]]
	},
	horizontal_rule: {
		group: 'block',
		parseDOM: [{ tag: 'hr' }],
		toDOM: (): DOMOutputSpec => ['hr']
	},
	...tableNodes({
		tableGroup: 'block',
		cellContent: 'inline*',
		cellAttributes: {
			align: {
				default: null,
				getFromDOM: (d) => (d as HTMLElement).style.textAlign || null,
				setDOMAttr: (v, attrs) => {
					if (v) attrs.style = `text-align: ${v}`;
				}
			}
		}
	}),
	text: { group: 'inline' },
	hard_break: {
		inline: true,
		group: 'inline',
		selectable: false,
		parseDOM: [{ tag: 'br' }],
		toDOM: (): DOMOutputSpec => ['br']
	}
};

export const schema = new Schema({
	nodes,
	marks: {
		// Links first so a link wraps bold words, not the other way round.
		link: {
			attrs: { href: {} },
			inclusive: false,
			parseDOM: [
				{
					tag: 'a[href]',
					getAttrs: (d) => ({ href: (d as HTMLElement).getAttribute('href') })
				}
			],
			toDOM: (m): DOMOutputSpec => ['a', { href: m.attrs.href, rel: 'noopener' }, 0]
		},
		strong: {
			parseDOM: [
				{ tag: 'strong' },
				{
					tag: 'b',
					getAttrs: (d) => (d as HTMLElement).style.fontWeight !== 'normal' && null
				},
				{
					style: 'font-weight',
					getAttrs: (v) => /^(bold(er)?|[6-9]\d{2,})$/.test(v as string) && null
				}
			],
			toDOM: (): DOMOutputSpec => ['strong', 0]
		},
		em: {
			parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }],
			toDOM: (): DOMOutputSpec => ['em', 0]
		},
		code: {
			excludes: '_',
			parseDOM: [{ tag: 'code' }],
			toDOM: (): DOMOutputSpec => ['code', 0]
		}
	}
});
