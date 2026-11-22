// The browser half of the formatted editor: the ProseMirror view with its plugins, keys,
// Markdown-style shortcuts, the boxes, sections, pictures and videos drawn as real blocks, the
// "/" menu's trigger, and paste clean-up. Loaded only on the editing screen (dynamic import).
import { baseKeymap, chainCommands, exitCode } from 'prosemirror-commands';
import { dropCursor } from 'prosemirror-dropcursor';
import { gapCursor } from 'prosemirror-gapcursor';
import { history, redo, undo } from 'prosemirror-history';
import {
	InputRule,
	inputRules,
	textblockTypeInputRule,
	wrappingInputRule
} from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import { DOMParser as PMDOMParser, Fragment, Slice, type Node as PMNode } from 'prosemirror-model';
import { liftListItem, sinkListItem, splitListItem } from 'prosemirror-schema-list';
import { EditorState, Plugin, PluginKey, type Command, type Transaction } from 'prosemirror-state';
import { goToNextCell, tableEditing } from 'prosemirror-tables';
import { EditorView, type NodeView } from 'prosemirror-view';
import { CALLOUT_LABELS } from '../layout.js';
import { safeImageUrl, safeLinkUrl } from '../markdown.js';
import { leaveBlock, setLink, toggleBold, toggleItalic } from './commands.js';
import { listsFromParagraphs, textToListHtml } from './paste.js';
import { schema } from './schema.js';

const S = schema.nodes;

export interface SlashState {
	query: string;
	from: number;
	to: number;
	left: number;
	top: number;
	bottom: number;
}

export interface ViewHooks {
	/** Every change (and every cursor move, so the toolbar can show what is on). */
	onChange: (view: EditorView, docChanged: boolean) => void;
	/** The "/" menu opened, changed its search, or closed (null). */
	onSlash: (s: SlashState | null) => void;
	/** A key while the "/" menu is open. True if the menu used it. */
	slashKey: (key: string) => boolean;
	/** Ctrl/Cmd+K. */
	onLinkKey: () => void;
	/** Words for buttons inside the blocks. */
	removeLabel?: string;
}

// ---- Shortcuts typed like Markdown: "## ", "- ", "1. ", "> " ----

function rules() {
	return inputRules({
		rules: [
			textblockTypeInputRule(/^(#{2,4})\s$/, S.heading, (m) => ({ level: m[1].length })),
			textblockTypeInputRule(/^#\s$/, S.heading, { level: 2 }),
			wrappingInputRule(/^\s*([-+*])\s$/, S.bullet_list),
			wrappingInputRule(
				/^(\d+)\.\s$/,
				S.ordered_list,
				(m) => ({ start: +m[1] }),
				(m, n) => n.childCount + n.attrs.start === +m[1]
			),
			wrappingInputRule(/^\s*>\s$/, S.blockquote),
			new InputRule(/^(?:---|___|\*\*\*)$/, (state, _m, start, end) => {
				const $s = state.doc.resolve(start);
				if ($s.parent.type !== S.paragraph || $s.depth !== 1) return null;
				return state.tr
					.replaceWith($s.before(), $s.after(), [S.horizontal_rule.create(), S.paragraph.create()])
					.scrollIntoView();
			}),
			// **bold** and *italic* as you type.
			new InputRule(/\*\*([^*\s][^*]*)\*\*$/, (state, m, start, end) =>
				state.tr
					.replaceWith(start, end, schema.text(m[1], [schema.marks.strong.create()]))
					.removeStoredMark(schema.marks.strong)
			),
			new InputRule(/(?:^|[^*])\*([^*\s][^*]*)\*$/, (state, m, start, end) => {
				const at = end - m[1].length - 1;
				return state.tr
					.replaceWith(at, end, schema.text(m[1], [schema.marks.em.create()]))
					.removeStoredMark(schema.marks.em);
			})
		]
	});
}

// ---- Keys ----

function keys(hooks: ViewHooks) {
	const br: Command = chainCommands(exitCode, (state, dispatch) => {
		dispatch?.(state.tr.replaceSelectionWith(S.hard_break.create()).scrollIntoView());
		return true;
	});
	return keymap({
		'Mod-z': undo,
		'Shift-Mod-z': redo,
		'Mod-y': redo,
		'Mod-b': toggleBold,
		'Mod-i': toggleItalic,
		'Mod-k': () => {
			hooks.onLinkKey();
			return true;
		},
		'Shift-Enter': br,
		Enter: chainCommands(splitListItem(S.list_item), leaveBlock),
		Tab: chainCommands(goToNextCell(1), sinkListItem(S.list_item)),
		'Shift-Tab': chainCommands(goToNextCell(-1), liftListItem(S.list_item))
	});
}

// ---- The "/" menu trigger ----

const slashKey = new PluginKey<SlashState | null>('slash');

function slash(hooks: ViewHooks) {
	const find = (state: EditorState): Omit<SlashState, 'left' | 'top' | 'bottom'> | null => {
		const { $from, empty } = state.selection;
		if (!empty || !$from.parent.isTextblock || $from.parent.type === S.code_block) return null;
		const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
		const m = /(?:^|\s)\/([\p{L}\p{N} ]{0,24})$/u.exec(before);
		if (!m || /\s{2}|^\s/.test(m[1])) return null;
		return { query: m[1], from: $from.pos - m[1].length - 1, to: $from.pos };
	};
	let open = false;
	return new Plugin({
		key: slashKey,
		props: {
			handleKeyDown(view, e) {
				if (!open) return false;
				if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'].includes(e.key)) {
					if (hooks.slashKey(e.key)) {
						e.preventDefault();
						return true;
					}
				}
				return false;
			}
		},
		view: () => ({
			update(view) {
				const f = view.hasFocus() || open ? find(view.state) : null;
				if (!f) {
					if (open) hooks.onSlash(null);
					open = false;
					return;
				}
				const c = view.coordsAtPos(f.from);
				open = true;
				hooks.onSlash({ ...f, left: c.left, top: c.top, bottom: c.bottom });
			},
			destroy() {
				if (open) hooks.onSlash(null);
			}
		})
	});
}

/** Remove the typed "/words" before running a menu choice. */
export function clearSlash(view: EditorView, s: SlashState) {
	view.dispatch(view.state.tr.delete(s.from, s.to));
}

// ---- Paste: keep only what the guide dialect has ----

function cleanFragment(frag: Fragment): Fragment {
	const out: PMNode[] = [];
	frag.forEach((n) => {
		if (n.type === S.image && !safeImageUrl(n.attrs.src)) {
			// A picture from another site or the clipboard: keep its words, not the picture.
			if (n.attrs.alt) out.push(S.paragraph.create(null, schema.text(n.attrs.alt)));
			return;
		}
		if (n.isText) {
			const marks = n.marks.filter(
				(m) => m.type !== schema.marks.link || safeLinkUrl(m.attrs.href)
			);
			out.push(n.mark(marks));
			return;
		}
		out.push(n.copy(cleanFragment(n.content)));
	});
	return Fragment.from(out);
}

function pasteHtml(html: string): string {
	// Word and Google Docs wrap everything in styles and comments.
	const clean = html
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<style[\s\S]*?<\/style>/gi, '')
		.replace(/<o:p>[\s\S]*?<\/o:p>/gi, '');
	// Word's list paragraphs (and typed bullets) become real lists; any bullet character left
	// as text is dropped.
	return listsFromParagraphs(clean).replace(
		/<span[^>]*mso-list:Ignore[^>]*>[\s\S]*?<\/span>/gi,
		''
	);
}

/** Plain text with bulleted or numbered lines pastes as a list; anything else as usual. */
function pasteText(text: string): Slice | null {
	const html = textToListHtml(text);
	if (!html) return null;
	const box = document.createElement('div');
	box.innerHTML = html;
	return PMDOMParser.fromSchema(schema).parseSlice(box);
}

// ---- Blocks drawn with their own controls ----

type GetPos = () => number | undefined;

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	attrs: Record<string, string> = {},
	text?: string
): HTMLElementTagNameMap[K] {
	const e = document.createElement(tag);
	for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
	if (text) e.textContent = text;
	return e;
}

/** appendChild for several nodes (the Workers types shadow Element.append here). */
function add(parent: Node, ...kids: Node[]) {
	for (const k of kids) parent.appendChild(k);
}

let uid = 0;

function removeButton(view: EditorView, getPos: GetPos, label: string) {
	const b = el('button', { type: 'button', class: 'rx-remove' }, label);
	b.addEventListener('click', () => {
		const pos = getPos();
		if (pos === undefined) return;
		const node = view.state.doc.nodeAt(pos);
		if (!node) return;
		view.dispatch(view.state.tr.delete(pos, pos + node.nodeSize));
		view.focus();
	});
	return b;
}

function setAttr(view: EditorView, getPos: GetPos, attrs: Record<string, unknown>) {
	const pos = getPos();
	if (pos === undefined) return;
	const node = view.state.doc.nodeAt(pos);
	if (!node) return;
	view.dispatch(view.state.tr.setNodeMarkup(pos, null, { ...node.attrs, ...attrs }));
}

/** Header controls are ordinary form fields: ProseMirror leaves their events alone. */
const ownEvents = (head: HTMLElement) => (e: Event) => head.contains(e.target as Node);

const KINDS = [
	['tip', CALLOUT_LABELS.tip],
	['warning', CALLOUT_LABELS.warning],
	['fix', CALLOUT_LABELS.fix],
	['note', CALLOUT_LABELS.note]
] as const;

class CalloutView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;
	private select: HTMLSelectElement;
	private title: HTMLInputElement;
	stopEvent: (e: Event) => boolean;
	constructor(node: PMNode, view: EditorView, getPos: GetPos) {
		const id = `rx-${++uid}`;
		this.dom = el('aside', { class: `rx-callout ${node.attrs.variant}` });
		const head = el('div', { class: 'rx-head', contenteditable: 'false' });
		const kindLabel = el('label', { class: 'visually-hidden', for: `${id}-k` }, 'Kind of box');
		this.select = el('select', { id: `${id}-k`, class: 'rx-kind' });
		for (const [v, label] of KINDS) {
			const o = el('option', { value: v }, label);
			add(this.select, o);
		}
		this.select.value = node.attrs.variant;
		this.select.addEventListener('change', () =>
			setAttr(view, getPos, { variant: this.select.value })
		);
		const titleLabel = el('label', { class: 'visually-hidden', for: `${id}-t` }, 'Box title');
		this.title = el('input', {
			id: `${id}-t`,
			class: 'rx-title',
			type: 'text',
			placeholder: 'Title (optional)',
			autocomplete: 'off'
		});
		this.title.value = node.attrs.title ?? '';
		this.title.addEventListener('change', () =>
			setAttr(view, getPos, { title: this.title.value.trim() || null })
		);
		add(
			head,
			kindLabel,
			this.select,
			titleLabel,
			this.title,
			removeButton(view, getPos, 'Remove box')
		);
		this.contentDOM = el('div', { class: 'rx-body' });
		add(this.dom, head, this.contentDOM);
		this.stopEvent = ownEvents(head);
	}
	update(node: PMNode) {
		if (node.type !== S.callout) return false;
		this.dom.className = `rx-callout ${node.attrs.variant}`;
		this.select.value = node.attrs.variant;
		if (document.activeElement !== this.title) this.title.value = node.attrs.title ?? '';
		return true;
	}
	ignoreMutation(m: { target: Node; type: string }) {
		return !this.contentDOM.contains(m.target) || m.type === 'selection';
	}
}

class DetailsView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;
	private summary: HTMLInputElement;
	stopEvent: (e: Event) => boolean;
	constructor(node: PMNode, view: EditorView, getPos: GetPos) {
		const id = `rx-${++uid}`;
		this.dom = el('div', { class: 'rx-details' });
		const head = el('div', { class: 'rx-head', contenteditable: 'false' });
		const tag = el('label', { class: 'rx-tag', for: id }, 'Opens to show');
		this.summary = el('input', { id, class: 'rx-title', type: 'text', autocomplete: 'off' });
		this.summary.value = node.attrs.summary;
		this.summary.addEventListener('change', () =>
			setAttr(view, getPos, { summary: this.summary.value.trim() || 'More details' })
		);
		add(head, tag, this.summary, removeButton(view, getPos, 'Remove section'));
		this.contentDOM = el('div', { class: 'rx-body' });
		add(this.dom, head, this.contentDOM);
		this.stopEvent = ownEvents(head);
	}
	update(node: PMNode) {
		if (node.type !== S.details) return false;
		if (document.activeElement !== this.summary) this.summary.value = node.attrs.summary;
		return true;
	}
	ignoreMutation(m: { target: Node; type: string }) {
		return !this.contentDOM.contains(m.target) || m.type === 'selection';
	}
}

class ImageView implements NodeView {
	dom: HTMLElement;
	private img: HTMLImageElement;
	private alt: HTMLInputElement;
	stopEvent: (e: Event) => boolean;
	constructor(node: PMNode, view: EditorView, getPos: GetPos) {
		const id = `rx-${++uid}`;
		this.dom = el('figure', { class: 'rx-figure' });
		this.img = el('img', { src: node.attrs.src, alt: node.attrs.alt, loading: 'lazy' });
		const cap = el('figcaption', { contenteditable: 'false' });
		const lbl = el('label', { for: id }, 'Describe the picture');
		this.alt = el('input', { id, type: 'text', autocomplete: 'off' });
		this.alt.value = node.attrs.alt;
		this.alt.addEventListener('change', () =>
			setAttr(view, getPos, { alt: this.alt.value.trim() })
		);
		add(cap, lbl, this.alt, removeButton(view, getPos, 'Remove picture'));
		add(this.dom, this.img, cap);
		this.stopEvent = ownEvents(cap);
	}
	update(node: PMNode) {
		if (node.type !== S.image) return false;
		if (this.img.getAttribute('src') !== node.attrs.src) this.img.src = node.attrs.src;
		this.img.alt = node.attrs.alt;
		if (document.activeElement !== this.alt) this.alt.value = node.attrs.alt;
		return true;
	}
	ignoreMutation() {
		return true;
	}
}

class VideoView implements NodeView {
	dom: HTMLElement;
	stopEvent: (e: Event) => boolean;
	constructor(node: PMNode, view: EditorView, getPos: GetPos) {
		this.dom = el('div', { class: 'rx-video' });
		const thumb = el('img', {
			src: `https://i.ytimg.com/vi/${node.attrs.id}/hqdefault.jpg`,
			alt: '',
			loading: 'lazy'
		});
		const bar = el('div', { class: 'rx-head', contenteditable: 'false' });
		add(
			bar,
			el('span', { class: 'rx-tag' }, 'YouTube video'),
			removeButton(view, getPos, 'Remove video')
		);
		add(this.dom, thumb, bar);
		this.stopEvent = ownEvents(bar);
	}
	ignoreMutation() {
		return true;
	}
}

// ---- The view ----

export function createView(
	place: HTMLElement,
	doc: PMNode,
	hooks: ViewHooks,
	attrs: Record<string, string>
): EditorView {
	const state = EditorState.create({
		doc,
		plugins: [
			// First, so the open "/" menu gets Enter and the arrows before the list keys do.
			slash(hooks),
			rules(),
			keys(hooks),
			keymap(baseKeymap),
			history(),
			dropCursor({ color: 'var(--acc, #1e5aa8)', width: 3 }),
			gapCursor(),
			tableEditing()
		]
	});
	const view: EditorView = new EditorView(place, {
		state,
		attributes: { ...attrs, class: 'rx-doc', spellcheck: 'true' },
		nodeViews: {
			callout: (n, v, g) => new CalloutView(n, v, g),
			details: (n, v, g) => new DetailsView(n, v, g),
			image: (n, v, g) => new ImageView(n, v, g),
			video: (n, v, g) => new VideoView(n, v, g)
		},
		transformPastedHTML: pasteHtml,
		clipboardTextParser: (text) => pasteText(text) as Slice,
		transformPasted: (slice) =>
			new Slice(cleanFragment(slice.content), slice.openStart, slice.openEnd),
		// A pasted web address on selected words makes them a link.
		handlePaste(v, e) {
			const text = e.clipboardData?.getData('text/plain')?.trim() ?? '';
			if (!v.state.selection.empty && /^https?:\/\/\S+$/.test(text) && safeLinkUrl(text)) {
				return setLink(text)(v.state, v.dispatch);
			}
			return false;
		},
		dispatchTransaction(tr: Transaction) {
			view.updateState(view.state.apply(tr));
			hooks.onChange(view, tr.docChanged);
		}
	});
	return view;
}

export { undo, redo };
