import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { parseWiki } from '../markdown.js';
import { insertTable, leaveBlock, setBox, setLink, toggleHeading, toggleList } from './commands.js';
import { loadMarkdown, savesFaithfully, saveMarkdown } from './roundtrip.js';

/** A state for `md` with the cursor at the end of the text `at`. */
function stateAt(md: string, at: string) {
	const doc = loadMarkdown(md).doc;
	let pos = -1;
	doc.descendants((n, p) => {
		if (pos < 0 && n.isText && n.text?.includes(at)) pos = p + n.text.indexOf(at) + at.length;
	});
	return EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
}

function apply(state: EditorState, cmd: Command) {
	let next = state;
	expect(cmd(state, (tr) => (next = state.apply(tr)))).toBe(true);
	return next;
}

const md = (state: EditorState) => saveMarkdown(loadMarkdown(''), state.doc);

describe('editor commands write the dialect', () => {
	it('heading on and off', () => {
		let s = apply(stateAt('Words', 'Words'), toggleHeading(2));
		expect(md(s)).toBe('## Words');
		s = apply(s, toggleHeading(2));
		expect(md(s)).toBe('Words');
	});

	it('steps and bullets, and switching between them', () => {
		let s = apply(stateAt('Turn on', 'Turn on'), toggleList('ordered'));
		expect(md(s)).toBe('1. Turn on');
		s = apply(s, toggleList('bullet'));
		expect(md(s)).toBe('- Turn on');
	});

	it('a box around a line, and a second box goes after it, not inside', () => {
		let s = apply(stateAt('Careful now', 'now'), setBox('warning'));
		expect(md(s)).toBe('> [!warning]\n> Careful now');
		s = apply(s, setBox('tip'));
		expect(parseWiki(md(s)).blocks.map((b) => b.t)).toEqual(['callout', 'callout']);
	});

	it('Enter on an empty last line leaves the box', () => {
		let s = apply(stateAt('Inside', 'Inside'), setBox('tip'));
		s = apply(s, (st, d) => {
			d?.(st.tr.split(st.selection.from));
			return true;
		});
		s = apply(s, leaveBlock);
		expect(s.selection.$from.depth).toBe(1);
		expect(md(s)).toBe('> [!tip]\n> Inside');
	});

	it('a new table has an empty header row and saves as a table', () => {
		const s = apply(stateAt('Before', 'Before'), insertTable(2, 1));
		const out = md(s);
		expect(parseWiki(out).blocks.map((b) => b.t)).toEqual(['p', 'table']);
		expect(savesFaithfully(s.doc, out)).toBe(true);
	});

	it('links only safe addresses', () => {
		const s = stateAt('See this', 'See this');
		expect(setLink('javascript:alert(1)')(s)).toBe(false);
		const sel = EditorState.create({
			doc: s.doc,
			selection: TextSelection.create(s.doc, 1, 9)
		});
		expect(md(apply(sel, setLink('/wiki/start')))).toBe('[See this](/wiki/start)');
	});
});
