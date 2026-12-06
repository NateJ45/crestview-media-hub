// The browser half of the shot list editor: the ProseMirror view with its keys, input rules,
// chip node view, bracket-note styling and paste reading. Loaded only where the editor is shown
// (a dynamic import from ShotListEditor.svelte). The schema, the commands and the text
// conversion are pure and live beside it.
import { baseKeymap } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import { inputRules } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, Plugin, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, EditorView, type NodeView } from 'prosemirror-view';
import { EXTRA_ICONS } from '../icon-paths.js';
import { sem } from '../semantics.js';
import { TAG_WORDS, splitNotes, type ShotTag } from '../shot-list.js';
import {
	backspace,
	beforeInputCommand,
	enter,
	mustRule,
	setTag,
	tagRule,
	toggleHeading,
	toggleMust,
	activeIn,
	type ShotActive
} from './commands.js';
import { docFromText, sliceFromText, textFromDoc } from './convert.js';
import { S } from './schema.js';

export { activeIn, setTag, toggleHeading, toggleMust, type ShotActive };
export { textFromDoc, docFromText };

/** The editor's own keys, shown in the toolbar's labels (Ctrl or Cmd is added by the caller). */
export const SHOT_KEYS = {
	heading: 'Alt-h',
	photo: 'Alt-p',
	video: 'Alt-v',
	both: 'Alt-b',
	detail: 'Alt-d',
	must: 'Alt-m'
} as const;

const TAG_STATE: Record<ShotTag, string> = {
	photo: 'job-photo',
	video: 'job-video',
	both: 'shot-both',
	detail: 'shot-detail'
};

const svgStar = () => {
	const ns = 'http://www.w3.org/2000/svg';
	const svg = document.createElementNS(ns, 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('width', '14');
	svg.setAttribute('height', '14');
	svg.setAttribute('fill', 'none');
	svg.setAttribute('stroke', 'currentColor');
	svg.setAttribute('stroke-width', '2.4');
	svg.setAttribute('stroke-linejoin', 'round');
	svg.setAttribute('aria-hidden', 'true');
	for (const d of EXTRA_ICONS.star) {
		const p = document.createElementNS(ns, 'path');
		p.setAttribute('d', d);
		svg.appendChild(p);
	}
	return svg;
};

/** A shot line: the chip and the star in a fixed left column, the words beside it. */
class ShotView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;
	private meta: HTMLElement;

	constructor(node: PMNode) {
		this.dom = document.createElement('div');
		this.dom.className = 'sle-shot';
		this.meta = document.createElement('span');
		this.meta.className = 'sle-meta';
		this.meta.contentEditable = 'false';
		this.contentDOM = document.createElement('div');
		this.contentDOM.className = 'sle-text';
		this.dom.appendChild(this.meta);
		this.dom.appendChild(this.contentDOM);
		this.draw(node);
	}

	private draw(node: PMNode) {
		const tag = node.attrs.tag as ShotTag | null;
		this.dom.setAttribute('data-tag', tag ?? '');
		this.dom.setAttribute('data-must', String(!!node.attrs.must));
		this.meta.replaceChildren();
		if (tag) {
			const chip = document.createElement('span');
			chip.className = 'sle-chip';
			chip.setAttribute('data-hue', sem(TAG_STATE[tag]).hue);
			chip.textContent = TAG_WORDS[tag];
			this.meta.appendChild(chip);
		}
		if (node.attrs.must) {
			const m = document.createElement('span');
			m.className = 'sle-must';
			m.appendChild(svgStar());
			m.appendChild(document.createTextNode('Must have'));
			this.meta.appendChild(m);
		}
	}

	update(node: PMNode) {
		if (node.type !== S.shot) return false;
		this.draw(node);
		return true;
	}

	ignoreMutation(m: ViewMutationRecord) {
		return !this.contentDOM.contains(m.target);
	}
}
type ViewMutationRecord = MutationRecord | { type: 'selection'; target: Node };

/** Words in brackets are drawn as a quiet note, with no change to the text itself. */
function notes() {
	return new Plugin({
		props: {
			decorations(state) {
				const out: Decoration[] = [];
				state.doc.descendants((node, pos) => {
					if (node.type !== S.shot) return;
					let at = pos + 1;
					for (const p of splitNotes(node.textContent)) {
						if (p.note) out.push(Decoration.inline(at, at + p.text.length, { class: 'sle-note' }));
						at += p.text.length;
					}
					return false;
				});
				return DecorationSet.create(state.doc, out);
			}
		}
	});
}

export interface ShotViewHooks {
	/** The brief as plain text after every change to the document. */
	onText: (text: string) => void;
	/** Every change and cursor move, so the toolbar can show what is on. */
	onState: (view: EditorView) => void;
}

/** Mod-Alt-letter keys (Ctrl on Windows and Linux, Cmd on a Mac). */
function keys() {
	return keymap({
		'Mod-z': undo,
		'Shift-Mod-z': redo,
		'Mod-y': redo,
		Enter: enter,
		Backspace: backspace,
		'Mod-Alt-h': toggleHeading,
		'Mod-Alt-p': setTag('photo'),
		'Mod-Alt-v': setTag('video'),
		'Mod-Alt-b': setTag('both'),
		'Mod-Alt-d': setTag('detail'),
		'Mod-Alt-m': toggleMust
	});
}

export function createShotView(
	place: HTMLElement,
	brief: string,
	hooks: ShotViewHooks,
	attrs: Record<string, string>
): EditorView {
	const state = EditorState.create({
		doc: docFromText(brief),
		plugins: [
			inputRules({ rules: [tagRule(), mustRule()] }),
			keys(),
			keymap(baseKeymap),
			history(),
			notes()
		]
	});
	const view: EditorView = new EditorView(place, {
		state,
		attributes: { ...attrs, class: 'sle-doc', spellcheck: 'true' },
		nodeViews: { shot: (n) => new ShotView(n) },
		// Pasted text is read with the same rules as a saved brief: headings, tags, stars, bullets.
		// A single plain line with none of that goes in as ordinary typing.
		handlePaste(v, e) {
			const pasted = e.clipboardData?.getData('text/plain') ?? '';
			if (!pasted.trim()) return false;
			const slice = sliceFromText(pasted);
			if (!slice) return false;
			const plainLine = !/\n/.test(pasted.trim()) && slice.content.childCount === 1;
			const only = slice.content.firstChild!;
			if (plainLine && only.type === S.shot && !only.attrs.tag && !only.attrs.must) return false;
			e.preventDefault();
			v.dispatch(v.state.tr.replaceSelection(slice).scrollIntoView());
			return true;
		},
		// Enter and Backspace on a phone come as beforeinput, not keydown (beforeInputCommand).
		handleDOMEvents: {
			beforeinput(v, e) {
				const cmd = beforeInputCommand((e as InputEvent).inputType);
				if (!cmd) return false;
				// Backspace inside a line's words stays the browser's (it keeps autocorrect happy).
				if ((e as InputEvent).inputType === 'deleteContentBackward') {
					const { empty, $from } = v.state.selection;
					if (!empty || $from.parentOffset > 0) return false;
				}
				if (!cmd(v.state, v.dispatch)) return false;
				e.preventDefault();
				return true;
			}
		},
		dispatchTransaction(tr: Transaction) {
			view.updateState(view.state.apply(tr));
			if (tr.docChanged) hooks.onText(textFromDoc(view.state.doc));
			hooks.onState(view);
		}
	});
	return view;
}

/** Replaces the whole document (the text box was edited, or the value changed outside). */
export function setBrief(view: EditorView, brief: string) {
	view.updateState(EditorState.create({ doc: docFromText(brief), plugins: view.state.plugins }));
}
