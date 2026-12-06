// The shot list editor's commands, shared by the keys, the input rules and the toolbar. They
// take a ProseMirror state and dispatch, so they run (and are tested) without a DOM.
import { chainCommands, joinBackward } from 'prosemirror-commands';
import { InputRule } from 'prosemirror-inputrules';
import { Selection, type Command, type EditorState } from 'prosemirror-state';
import type { ShotTag } from '../shot-list.js';
import { S } from './schema.js';

/** "Photo: " at the start of a line, typed. */
export const TAG_RULE = /^(photo|video|both|detail):\s$/i;
/** "! " at the start of a line, typed. */
export const MUST_RULE = /^!\s$/;

/** What a shot line looks like for the toolbar and the keys: the shots (or headings) under the selection. */
function blocks(state: EditorState) {
	const { from, to } = state.selection;
	const out: { node: (typeof state.doc)['firstChild'] & object; pos: number }[] = [];
	state.doc.nodesBetween(from, to, (node, pos) => {
		if (node.type === S.shot || node.type === S.heading) out.push({ node, pos });
		return false;
	});
	return out;
}

/** What is on under the selection, for the toolbar's pressed states. */
export interface ShotActive {
	heading: boolean;
	/** The tag every selected shot has, or null when they differ or have none. */
	tag: ShotTag | null;
	must: boolean;
}

export function activeIn(state: EditorState): ShotActive {
	const list = blocks(state);
	const shots = list.filter((b) => b.node.type === S.shot);
	const tags = new Set(shots.map((b) => b.node.attrs.tag as ShotTag | null));
	return {
		heading: list.length > 0 && list.every((b) => b.node.type === S.heading),
		tag: tags.size === 1 ? ([...tags][0] ?? null) : null,
		must: shots.length > 0 && shots.every((b) => b.node.attrs.must)
	};
}

/** Tag every selected shot; when they all have this tag already, take it off. */
export const setTag =
	(tag: ShotTag): Command =>
	(state, dispatch) => {
		const shots = blocks(state).filter((b) => b.node.type === S.shot);
		if (!shots.length) return false;
		if (dispatch) {
			const off = shots.every((b) => b.node.attrs.tag === tag);
			const tr = state.tr;
			for (const b of shots)
				tr.setNodeMarkup(b.pos, undefined, { ...b.node.attrs, tag: off ? null : tag });
			dispatch(tr.scrollIntoView());
		}
		return true;
	};

/** Mark every selected shot a must-have, or take the star off when they all have it. */
export const toggleMust: Command = (state, dispatch) => {
	const shots = blocks(state).filter((b) => b.node.type === S.shot);
	if (!shots.length) return false;
	if (dispatch) {
		const off = shots.every((b) => b.node.attrs.must);
		const tr = state.tr;
		for (const b of shots) tr.setNodeMarkup(b.pos, undefined, { ...b.node.attrs, must: !off });
		dispatch(tr.scrollIntoView());
	}
	return true;
};

/** Shots become headings (their tag and star go); headings become shots. */
export const toggleHeading: Command = (state, dispatch) => {
	const list = blocks(state);
	if (!list.length) return false;
	if (dispatch) {
		const toShot = list.every((b) => b.node.type === S.heading);
		const tr = state.tr;
		for (const b of list)
			tr.setNodeMarkup(b.pos, toShot ? S.shot : S.heading, toShot ? undefined : null);
		dispatch(tr.scrollIntoView());
	}
	return true;
};

const noMatchAt = (state: EditorState, start: number) => {
	const $s = state.doc.resolve(start);
	return $s.parent.type !== S.shot || $s.parentOffset !== 0 ? null : $s;
};

/** Typing "Photo: " (and the others) at the start of a shot line turns it into the chip. */
export const tagRule = () =>
	new InputRule(TAG_RULE, (state, match, start, end) => {
		const $s = noMatchAt(state, start);
		if (!$s) return null;
		const tag = match[1].toLowerCase() as ShotTag;
		return state.tr
			.delete(start, end)
			.setNodeMarkup($s.before(), undefined, { ...$s.parent.attrs, tag });
	});

/** Typing "! " at the start of a shot line marks it a must-have. */
export const mustRule = () =>
	new InputRule(MUST_RULE, (state, _m, start, end) => {
		const $s = noMatchAt(state, start);
		if (!$s) return null;
		return state.tr
			.delete(start, end)
			.setNodeMarkup($s.before(), undefined, { ...$s.parent.attrs, must: true });
	});

/**
 * Enter. A shot line ending in ":" (no tag) becomes a heading and a fresh shot opens under it;
 * Enter on an empty tagged line takes the tag, then the star, off; Enter in a heading opens a
 * shot under it. Anything else splits the line (the second half keeps the tag).
 */
export const enter: Command = (state, dispatch) => {
	const sel = state.selection;
	const $from = sel.$from;
	const node = $from.parent;
	if (node.type !== S.shot && node.type !== S.heading) return false;
	const tr = state.tr;
	if (!sel.empty) tr.deleteSelection();
	const at = tr.selection.$from;
	const parent = at.parent;
	const atEnd = at.parentOffset === parent.content.size;
	const words = parent.textContent.trim();

	if (
		parent.type === S.shot &&
		atEnd &&
		!parent.attrs.tag &&
		words.length > 1 &&
		words.endsWith(':')
	) {
		if (dispatch) {
			const before = at.before();
			const colon = at.pos - 1;
			tr.delete(colon, at.pos).setNodeMarkup(before, S.heading, null);
			const end = tr.doc.resolve(before + 1).after();
			tr.insert(end, S.shot.create());
			tr.setSelection(Selection.near(tr.doc.resolve(end + 1)));
			dispatch(tr.scrollIntoView());
		}
		return true;
	}
	if (parent.type === S.shot && !words && (parent.attrs.tag || parent.attrs.must) && sel.empty) {
		if (dispatch) {
			const next = parent.attrs.tag
				? { tag: null, must: parent.attrs.must }
				: { tag: null, must: false };
			dispatch(tr.setNodeMarkup(at.before(), undefined, next));
		}
		return true;
	}
	if (dispatch) {
		const fresh = atEnd || parent.type === S.heading;
		tr.split(tr.selection.from, 1, fresh ? [{ type: S.shot }] : undefined);
		dispatch(tr.scrollIntoView());
	}
	return true;
};

/** Backspace at the very start of a line: take off the tag, then the star, then a heading becomes a shot. */
export const backspace: Command = (state, dispatch) => {
	const { $from, empty } = state.selection;
	if (!empty || $from.parentOffset !== 0) return false;
	const node = $from.parent;
	if (node.type === S.shot && (node.attrs.tag || node.attrs.must)) {
		if (dispatch)
			dispatch(
				state.tr.setNodeMarkup(
					$from.before(),
					undefined,
					node.attrs.tag ? { ...node.attrs, tag: null } : { ...node.attrs, must: false }
				)
			);
		return true;
	}
	if (node.type === S.heading) {
		if (dispatch) dispatch(state.tr.setNodeMarkup($from.before(), S.shot, undefined));
		return true;
	}
	return false;
};

/**
 * Phones (Chrome on Android, Safari on iOS) do not hand Enter and Backspace to the keys on
 * keydown: ProseMirror lets the browser edit the page and reads the change back. The shot line's
 * chip lives outside its text, so a line split or join made by the browser is never read back
 * and the editor and the saved brief part ways. So the editor answers the `beforeinput`
 * that comes first with the same commands as the keys, and cancels the browser's own edit. Null:
 * leave it to the browser (ordinary typing).
 */
export function beforeInputCommand(inputType: string): Command | null {
	if (inputType === 'insertParagraph' || inputType === 'insertLineBreak') return enter;
	if (inputType === 'deleteContentBackward') return chainCommands(backspace, joinBackward);
	return null;
}
