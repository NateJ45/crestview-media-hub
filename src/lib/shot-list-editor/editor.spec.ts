// The shot list editor without a browser: the text round trip (parse -> document -> serialize) both
// ways, the input rules, the keys and the toolbar commands, run on ProseMirror states.
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { parseShotList } from '../shot-list.js';
import {
	MUST_RULE,
	TAG_RULE,
	activeIn,
	backspace,
	beforeInputCommand,
	enter,
	setTag,
	toggleHeading,
	toggleMust
} from './commands.js';
import { docFromText, sliceFromText, textFromDoc } from './convert.js';
import { S } from './schema.js';

const CANON =
	'Fellowship 4:00:\n! Photo: Welcome table (wide)\nVideo: The carol\nDetail: Candles\n\nCandlelight 5:30pm:\nBoth: The kids\nPlain line';

describe('round trip: text to document to text', () => {
	it('keeps canonical text exactly', () => {
		expect(textFromDoc(docFromText(CANON))).toBe(CANON);
	});
	it('reads back as the same list for old plain lists and every convention', () => {
		for (const t of [
			'- a\n- b\n\n2. c',
			'Doors:\n* Photo: x\n! y\nz:\nVideo: Before 4pm: stuff',
			'Photo: wide:\n[note only]\n(and this)',
			'-5 stops under\n3 candles',
			'Before 4pm:\nBoth: ! Kids (small) and [big]',
			'only a heading:',
			''
		]) {
			const out = textFromDoc(docFromText(t));
			const strip = (s: ReturnType<typeof parseShotList>) =>
				s.map((x) => ({ h: x.heading, s: x.shots.map((y) => [y.tag, y.must, y.text]) }));
			expect(strip(parseShotList(out)), t).toEqual(strip(parseShotList(t)));
			// And stable: a second pass writes the same text.
			expect(textFromDoc(docFromText(out)), t).toBe(out);
		}
	});
	it('an empty brief is one empty line to type into, and saves as nothing', () => {
		const d = docFromText('');
		expect(d.childCount).toBe(1);
		expect(d.firstChild!.type).toBe(S.shot);
		expect(textFromDoc(d)).toBe('');
	});
	it('a line the person ended with a colon is saved as a heading', () => {
		const d = S.doc.create(null, [
			S.shot.create(null, S.shot.schema.text('Wrap up:')),
			S.shot.create({ tag: 'photo', must: false }, S.shot.schema.text('Door'))
		]);
		expect(textFromDoc(d)).toBe('Wrap up:\nPhoto: Door');
	});
	it('turns pasted text into blocks with the same reading, and nothing into null', () => {
		const slice = sliceFromText('Before:\n- Photo: a\n! b')!;
		expect(slice.content.childCount).toBe(3);
		expect(slice.content.child(0).type).toBe(S.heading);
		expect(slice.content.child(1).attrs).toEqual({ tag: 'photo', must: false });
		expect(slice.content.child(2).attrs).toEqual({ tag: null, must: true });
		expect(sliceFromText('  \n ')).toBeNull();
	});
});

describe('typing rules', () => {
	it('match a tag word and a star only at the start, with the space that ends them', () => {
		expect(TAG_RULE.exec('Photo: ')?.[1]).toBe('Photo');
		expect(TAG_RULE.test('detail: ')).toBe(true);
		expect(TAG_RULE.test('Wide photo: ')).toBe(false);
		expect(TAG_RULE.test('Photo:')).toBe(false);
		expect(MUST_RULE.test('! ')).toBe(true);
		expect(MUST_RULE.test('!x ')).toBe(false);
	});
});

/** A state with the cursor at `pos` (document positions) in `brief`. */
function at(brief: string, pos?: number): EditorState {
	const doc = docFromText(brief);
	const base = EditorState.create({ doc });
	const p = pos ?? doc.content.size - 1;
	return base.apply(base.tr.setSelection(TextSelection.create(doc, p)));
}
const run = (cmd: typeof enter, s: EditorState) => {
	let out = s;
	const ok = cmd(s, (tr) => (out = s.apply(tr)));
	return { ok, state: out };
};

describe('commands', () => {
	it('tag toggles on every selected shot, and off when they all have it', () => {
		const s = at('Wide\nClose');
		const all = s.apply(s.tr.setSelection(TextSelection.create(s.doc, 1, s.doc.content.size - 1)));
		const tagged = run(setTag('video'), all).state;
		expect(textFromDoc(tagged.doc)).toBe('Video: Wide\nVideo: Close');
		expect(activeIn(tagged).tag).toBe('video');
		expect(textFromDoc(run(setTag('video'), tagged).state.doc)).toBe('Wide\nClose');
		expect(textFromDoc(run(setTag('photo'), tagged).state.doc)).toBe('Photo: Wide\nPhoto: Close');
	});
	it('must toggles the star', () => {
		const s = at('Wide');
		const on = run(toggleMust, s).state;
		expect(textFromDoc(on.doc)).toBe('! Wide');
		expect(activeIn(on).must).toBe(true);
		expect(textFromDoc(run(toggleMust, on).state.doc)).toBe('Wide');
	});
	it('heading toggles a shot to a heading (tag and star go) and back', () => {
		const s = at('! Photo: Fellowship 4:00');
		const h = run(toggleHeading, s).state;
		expect(h.doc.firstChild!.type).toBe(S.heading);
		expect(textFromDoc(h.doc)).toBe('Fellowship 4:00:');
		expect(activeIn(h).heading).toBe(true);
		expect(run(toggleHeading, h).state.doc.firstChild!.type).toBe(S.shot);
	});
	it('does nothing when there is nothing to tag', () => {
		const s = at('Section:\nA', 3);
		expect(s.doc.firstChild!.type).toBe(S.heading);
		expect(setTag('photo')(s)).toBe(false);
	});
	it('Enter after a line ending in a colon makes it a heading and opens a new shot', () => {
		const s = at('Fellowship 4:00:');
		// The editor turned "Fellowship 4:00:" into a shot only if typed; build one.
		const shot = EditorState.create({
			doc: S.doc.create(null, [S.shot.create(null, S.shot.schema.text('Fellowship 4:00:'))])
		});
		const cur = shot.apply(
			shot.tr.setSelection(TextSelection.create(shot.doc, shot.doc.content.size - 1))
		);
		const out = run(enter, cur).state;
		expect(out.doc.childCount).toBe(2);
		expect(out.doc.child(0).type).toBe(S.heading);
		expect(out.doc.child(0).textContent).toBe('Fellowship 4:00');
		expect(out.doc.child(1).type).toBe(S.shot);
		expect(out.selection.$from.parent).toBe(out.doc.child(1));
		void s;
	});
	it('Enter at the end of a shot opens an untagged shot; Enter in a heading opens a shot', () => {
		const a = run(enter, at('Photo: Wide')).state;
		expect(a.doc.childCount).toBe(2);
		expect(a.doc.child(1).attrs).toEqual({ tag: null, must: false });
		const h = at('Soon:\nA', 3);
		const b = run(enter, h).state;
		expect(b.doc.child(1).type).toBe(S.shot);
		expect(b.doc.child(0).textContent).toBe('So');
	});
	it('Enter on an empty tagged line takes the tag off; Backspace at the start does the same, then the star, then a heading', () => {
		const tagged = S.doc.create(null, [S.shot.create({ tag: 'photo', must: true })]);
		const s = EditorState.create({ doc: tagged });
		const cur = s.apply(s.tr.setSelection(TextSelection.create(s.doc, 1)));
		const e1 = run(enter, cur).state;
		expect(e1.doc.firstChild!.attrs).toEqual({ tag: null, must: true });
		const b1 = run(backspace, cur).state;
		expect(b1.doc.firstChild!.attrs).toEqual({ tag: null, must: true });
		const b2 = run(backspace, b1).state;
		expect(b2.doc.firstChild!.attrs).toEqual({ tag: null, must: false });
		const head = at('Soon:', 1);
		expect(head.doc.firstChild!.type).toBe(S.heading);
		expect(run(backspace, head).state.doc.firstChild!.type).toBe(S.shot);
		expect(backspace(b2)).toBe(false);
	});
});

describe('phones: Enter and Backspace arrive as beforeinput', () => {
	it('a new line runs the same Enter, Backspace at a line start joins or untags, typing is left alone', () => {
		const para = beforeInputCommand('insertParagraph')!;
		const split = run(para, at('Photo: Wide')).state;
		expect(split.doc.childCount).toBe(2);
		expect(split.doc.child(0).attrs.tag).toBe('photo');
		expect(split.doc.child(1).attrs.tag).toBeNull();
		expect(beforeInputCommand('insertLineBreak')).toBe(enter);

		const back = beforeInputCommand('deleteContentBackward')!;
		// Position 6 is the start of the second line's words.
		const joined = run(back, at('One\nTwo', 6)).state;
		expect(textFromDoc(joined.doc)).toBe('OneTwo');
		const untagged = run(back, at('One\nVideo: Two', 6)).state;
		expect(textFromDoc(untagged.doc)).toBe('One\nTwo');

		expect(beforeInputCommand('insertText')).toBeNull();
	});
});
