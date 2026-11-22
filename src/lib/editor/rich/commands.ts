// What the toolbar, the "/" menu and the shortcuts do to the formatted editor. Each is a
// ProseMirror command: (state, dispatch?) => boolean, so the toolbar can also ask whether a
// button is on (bold under the cursor, a heading, a list). Pure: no DOM.
import { setBlockType, toggleMark, wrapIn } from 'prosemirror-commands';
import type { Mark, MarkType, Node as PMNode, NodeType } from 'prosemirror-model';
import { liftListItem, wrapInList } from 'prosemirror-schema-list';
import { TextSelection, type Command, type EditorState } from 'prosemirror-state';
import {
	addColumnAfter,
	addRowAfter,
	deleteColumn,
	deleteRow,
	deleteTable,
	isInTable
} from 'prosemirror-tables';
import { safeLinkUrl } from '../markdown.js';
import { schema } from './schema.js';

const S = schema.nodes;
const M = schema.marks;

export type BoxKind = 'tip' | 'warning' | 'fix' | 'note';

export const toggleBold: Command = toggleMark(M.strong);
export const toggleItalic: Command = toggleMark(M.em);

export function markActive(state: EditorState, type: MarkType): boolean {
	const { from, $from, to, empty } = state.selection;
	if (empty) return !!type.isInSet(state.storedMarks || $from.marks());
	return state.doc.rangeHasMark(from, to, type);
}

/** The nearest ancestor of the cursor of one of these types, with its depth. */
function ancestor(state: EditorState, types: NodeType[]): { node: PMNode; depth: number } | null {
	const { $from } = state.selection;
	for (let d = $from.depth; d > 0; d--) {
		const node = $from.node(d);
		if (types.includes(node.type)) return { node, depth: d };
	}
	return null;
}

export const headingLevel = (state: EditorState): number | null => {
	const p = state.selection.$from.parent;
	return p.type === S.heading ? (p.attrs.level as number) : null;
};

/** Heading on, or back to a paragraph when it is already that heading. */
export function toggleHeading(level: 2 | 3 | 4): Command {
	return (state, dispatch) =>
		headingLevel(state) === level
			? setBlockType(S.paragraph)(state, dispatch)
			: setBlockType(S.heading, { level })(state, dispatch);
}

/** Which list the cursor is in, nearest first. */
export function listKind(state: EditorState): 'bullet' | 'ordered' | null {
	const a = ancestor(state, [S.bullet_list, S.ordered_list]);
	return a ? (a.node.type === S.bullet_list ? 'bullet' : 'ordered') : null;
}

/** Bulleted list or Steps: on, off, or switch the list the cursor is in to the other kind. */
export function toggleList(kind: 'bullet' | 'ordered'): Command {
	const type = kind === 'bullet' ? S.bullet_list : S.ordered_list;
	return (state, dispatch) => {
		const a = ancestor(state, [S.bullet_list, S.ordered_list]);
		if (a && a.node.type === type) return liftListItem(S.list_item)(state, dispatch);
		if (a) {
			if (dispatch) {
				const pos = state.selection.$from.before(a.depth);
				dispatch(state.tr.setNodeMarkup(pos, type, kind === 'ordered' ? { start: 1 } : null));
			}
			return true;
		}
		// From a heading, make it a paragraph first so the list item can hold it.
		if (state.selection.$from.parent.type === S.heading) {
			let tr = state.tr.setBlockType(state.selection.from, state.selection.to, S.paragraph);
			const next = state.apply(tr);
			return wrapInList(type)(next, (t2) => {
				t2.steps.forEach((s) => tr.step(s));
				dispatch?.(tr);
			});
		}
		return wrapInList(type)(state, dispatch);
	};
}

export const boxKind = (state: EditorState): BoxKind | null =>
	(ancestor(state, [S.callout])?.node.attrs.variant as BoxKind) ?? null;

/** Put the selected blocks in a box (or change the box they are in to this kind). */
export function setBox(variant: BoxKind): Command {
	return (state, dispatch) => {
		const box = () => S.callout.create({ variant, title: null }, S.paragraph.create());
		const a = ancestor(state, [S.callout, S.details]);
		if (a) {
			// Already in a box or a section: the new box goes after it, never inside it.
			if (dispatch) {
				const at = state.selection.$from.after(a.depth);
				const tr = state.tr.insert(at, box());
				tr.setSelection(TextSelection.create(tr.doc, at + 2));
				dispatch(tr.scrollIntoView());
			}
			return true;
		}
		if (wrapIn(S.callout, { variant, title: null })(state, dispatch)) return true;
		return insertBlocks([box()])(state, dispatch);
	};
}

/**
 * Enter on an empty last line of a box, a section or a quote steps out of it (the empty line
 * moves to just after it), the way Notion and Ghost let you leave a block.
 */
export const leaveBlock: Command = (state, dispatch) => {
	const { $from, empty } = state.selection;
	if (!empty || $from.parent.type !== S.paragraph || $from.parent.content.size) return false;
	const d = $from.depth - 1;
	if (d < 1) return false;
	const holder = $from.node(d);
	if (![S.callout, S.details, S.blockquote].includes(holder.type)) return false;
	if ($from.index(d) !== holder.childCount - 1 || holder.childCount < 2) return false;
	if (dispatch) {
		const tr = state.tr.delete($from.before(), $from.after());
		const at = tr.mapping.map($from.after(d));
		tr.insert(at, S.paragraph.create());
		tr.setSelection(TextSelection.create(tr.doc, at + 1));
		dispatch(tr.scrollIntoView());
	}
	return true;
};

/** Put the selected blocks in an expandable section. */
export const setDetails: Command = (state, dispatch) =>
	wrapIn(S.details, { summary: 'More details' })(state, dispatch) ||
	insertBlocks([S.details.create({ summary: 'More details' }, S.paragraph.create())])(
		state,
		dispatch
	);

/**
 * Insert blocks after the block the cursor is in (or in place of an empty paragraph), and put
 * the cursor in the first place it can type.
 */
export function insertBlocks(nodes: PMNode[]): Command {
	return (state, dispatch) => {
		const { $from } = state.selection;
		// The top-most textblock-level position we can insert after: the cursor's own block.
		let depth = $from.depth;
		while (depth > 0 && !$from.node(depth - 1).type.contentMatch.matchType(nodes[0].type)) depth--;
		if (depth === 0 && !state.doc.type.contentMatch.matchType(nodes[0].type)) return false;
		if (!dispatch) return true;
		const parent = $from.node(depth);
		const empty =
			depth > 0 &&
			parent.type === S.paragraph &&
			parent.content.size === 0 &&
			$from.depth === depth;
		const tr = state.tr;
		let at: number;
		if (empty) {
			at = $from.before(depth);
			tr.replaceWith(at, $from.after(depth), nodes);
		} else {
			at = depth > 0 ? $from.after(depth) : $from.pos;
			tr.insert(at, nodes);
		}
		// Cursor into the first spot that takes text, else after what was added.
		const end = at + nodes.reduce((n, x) => n + x.nodeSize, 0);
		let placed = false;
		tr.doc.nodesBetween(at, end, (n, pos) => {
			if (placed) return false;
			if (n.isTextblock) {
				tr.setSelection(TextSelection.create(tr.doc, pos + 1));
				placed = true;
				return false;
			}
			return true;
		});
		if (!placed) {
			if (end >= tr.doc.content.size || !tr.doc.resolve(end).nodeAfter) {
				tr.insert(end, S.paragraph.create());
			}
			tr.setSelection(TextSelection.near(tr.doc.resolve(end + 1)));
		}
		dispatch(tr.scrollIntoView());
		return true;
	};
}

export const insertImage = (src: string, alt: string) =>
	insertBlocks([S.image.create({ src, alt })]);

export const insertVideo = (id: string) => insertBlocks([S.video.create({ id })]);

export const insertRule = insertBlocks([S.horizontal_rule.create()]);

/** A table with an empty header row (shown bold), then empty rows. */
export function insertTable(cols = 2, rows = 2): Command {
	const header = S.table_row.create(
		null,
		Array.from({ length: cols }, () => S.table_header.create())
	);
	const body = Array.from({ length: rows }, () =>
		S.table_row.create(
			null,
			Array.from({ length: cols }, () => S.table_cell.create())
		)
	);
	return insertBlocks([S.table.create(null, [header, ...body])]);
}

export const inTable = (state: EditorState) => isInTable(state);
export const tableCommands = {
	addRow: addRowAfter,
	addColumn: addColumnAfter,
	removeRow: deleteRow,
	removeColumn: deleteColumn,
	removeTable: deleteTable
};

/** The link under the cursor: its address and where it starts and ends. */
export function linkAt(state: EditorState): { href: string; from: number; to: number } | null {
	const { $from } = state.selection;
	const parent = $from.parent;
	const find = (m: readonly Mark[]) => m.find((x) => x.type === M.link);
	const mark = find($from.marks()) ?? find(parent.maybeChild($from.index())?.marks ?? []);
	if (!mark) return null;
	// Runs of neighbouring text with this same link; return the one around the cursor.
	let pos = $from.start();
	let from = -1;
	let found: { from: number; to: number } | null = null;
	parent.forEach((child) => {
		const end = pos + child.nodeSize;
		if (find(child.marks)?.eq(mark)) {
			if (from < 0) from = pos;
			if (!found && from <= $from.pos && end >= $from.pos) found = { from, to: end };
			else if (found && found.to === pos) found.to = end;
		} else from = -1;
		pos = end;
	});
	return found
		? { href: mark.attrs.href as string, ...(found as { from: number; to: number }) }
		: null;
}

/**
 * Link the selected words to `href`. With nothing selected, change the link under the cursor,
 * or add `text` (the guide's title, or the address) as a new link.
 */
export function setLink(href: string, text?: string): Command {
	return (state, dispatch) => {
		const safe = safeLinkUrl(href);
		if (!safe) return false;
		const mark = M.link.create({ href: safe });
		const { from, to, empty } = state.selection;
		if (!dispatch) return true;
		const tr = state.tr;
		if (!empty) {
			tr.removeMark(from, to, M.link).addMark(from, to, mark);
		} else {
			const cur = linkAt(state);
			if (cur) tr.removeMark(cur.from, cur.to, M.link).addMark(cur.from, cur.to, mark);
			else {
				const words = text || safe;
				tr.insertText(words, from).addMark(from, from + words.length, mark);
				tr.setSelection(TextSelection.create(tr.doc, from + words.length));
				tr.removeStoredMark(M.link);
			}
		}
		dispatch(tr.scrollIntoView());
		return true;
	};
}

export const removeLink: Command = (state, dispatch) => {
	const cur = linkAt(state);
	const { from, to, empty } = state.selection;
	if (!cur && empty) return false;
	if (dispatch)
		dispatch(
			empty && cur
				? state.tr.removeMark(cur.from, cur.to, M.link)
				: state.tr.removeMark(from, to, M.link)
		);
	return true;
};
