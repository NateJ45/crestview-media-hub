// The editor toolbar's text edits. Placeholder text only.
import { describe, expect, it } from 'vitest';
import {
	calloutBlock,
	detailsBlock,
	diffRange,
	imageMarkdown,
	insertBlock,
	lineButton,
	linkAt,
	onBlankLine,
	toggleLines,
	toggleWrap,
	wrapSelection,
	youtubeLink,
	TABLE_SNIPPET
} from './editor-text';
import { parseWiki } from './markdown';

const at = (value: string, start: number, end = start) => ({ value, start, end });
const sel = (r: { value: string; start: number; end: number }) => r.value.slice(r.start, r.end);

describe('wrapSelection', () => {
	it('wraps the selection and keeps it selected', () => {
		const r = wrapSelection(at('say hello now', 4, 9), '**');
		expect(r.value).toBe('say **hello** now');
		expect(sel(r)).toBe('hello');
	});
	it('inserts a selected placeholder when nothing is selected', () => {
		const r = wrapSelection(at('ab', 1), '**', '**', 'bold words');
		expect(r.value).toBe('a**bold words**b');
		expect(sel(r)).toBe('bold words');
	});
});

describe('toggleWrap', () => {
	it('adds bold to a selection', () => {
		expect(toggleWrap(at('a word here', 2, 6), '**').value).toBe('a **word** here');
	});
	it('removes bold when the selection includes the marks', () => {
		const r = toggleWrap(at('a **word** here', 2, 10), '**');
		expect(r.value).toBe('a word here');
		expect(sel(r)).toBe('word');
	});
	it('removes bold when the marks sit just outside the selection', () => {
		const r = toggleWrap(at('a **word** here', 4, 8), '**');
		expect(r.value).toBe('a word here');
		expect(sel(r)).toBe('word');
	});
	it('marks the word under a bare cursor', () => {
		const r = toggleWrap(at('a word here', 4), '_');
		expect(r.value).toBe('a _word_ here');
		expect(sel(r)).toBe('word');
	});
	it('uses the placeholder when there is no word', () => {
		expect(toggleWrap(at('', 0), '**', 'bold').value).toBe('**bold**');
	});
});

describe('insertBlock', () => {
	it('puts blank lines round the block in the middle of text', () => {
		const r = insertBlock(at('one\ntwo', 3), 'BLOCK');
		expect(r.value).toBe('one\n\nBLOCK\n\ntwo');
	});
	it('adds nothing extra when the cursor already sits between blank lines', () => {
		const r = insertBlock(at('one\n\n\n\ntwo', 5), 'BLOCK');
		expect(r.value).toBe('one\n\nBLOCK\n\ntwo');
	});
	it('starts a page with no leading blank line and ends it with a newline', () => {
		expect(insertBlock(at('', 0), 'BLOCK').value).toBe('BLOCK\n');
	});
	it('tops up one newline after a single line break', () => {
		const r = insertBlock(at('one\n', 4), 'BLOCK');
		expect(r.value).toBe('one\n\nBLOCK\n');
	});
	it('replaces a selection', () => {
		expect(insertBlock(at('keep OLD keep', 5, 8), 'NEW').value).toBe('keep\n\nNEW\n\nkeep');
	});
	it('selects a placeholder inside the snippet', () => {
		const r = insertBlock(at('', 0), '> [!tip]\n> Say it here.', 'Say it here.');
		expect(sel(r)).toBe('Say it here.');
	});
	it('puts the cursor after the block otherwise', () => {
		const r = insertBlock(at('x', 1), 'BLOCK');
		expect(r.start).toBe(r.end);
		expect(r.value.slice(0, r.start)).toBe('x\n\nBLOCK');
	});
});

describe('callouts, details, table, video', () => {
	it('makes a callout the guide reader understands', () => {
		const doc = parseWiki(calloutBlock(at('', 0), 'warning').value);
		expect(doc.blocks[0]).toMatchObject({ t: 'callout', variant: 'warning' });
	});
	it('turns selected lines into a callout body', () => {
		const r = calloutBlock(at('Mute the desk.\nThen wait.', 0, 25), 'tip');
		expect(r.value.startsWith('> [!tip]\n> Mute the desk.\n> Then wait.')).toBe(true);
	});
	it('makes an expandable section from the selection', () => {
		const doc = parseWiki(detailsBlock(at('Sam knows this.', 0, 15)).value);
		expect(doc.blocks[0]).toMatchObject({ t: 'details' });
	});
	it('the table starter parses as a table', () => {
		expect(parseWiki(TABLE_SNIPPET).blocks[0]).toMatchObject({ t: 'table' });
	});
	it('a pasted YouTube link becomes a video block', () => {
		const url = youtubeLink(' https://youtu.be/abcdefghijk ');
		expect(url).toBe('https://youtu.be/abcdefghijk');
		expect(parseWiki(insertBlock(at('', 0), url!).value).blocks[0]).toEqual({
			t: 'video',
			id: 'abcdefghijk'
		});
		expect(youtubeLink('https://example.com/x')).toBeNull();
	});
	it('cleans a picture description', () => {
		expect(imageMarkdown('The [desk]\nfrom above', '/wiki/asset/abc')).toBe(
			'![The desk from above](/wiki/asset/abc)'
		);
	});
});

describe('linkAt', () => {
	it('uses the selection as the link words', () => {
		const r = linkAt(at('see the desk', 8, 12), '/wiki/sound/desk');
		expect(r.value).toBe('see the [desk](/wiki/sound/desk)');
		expect(sel(r)).toBe('desk');
	});
	it('falls back to the given words', () => {
		expect(linkAt(at('', 0), '/wiki/a', 'Desk basics').value).toBe('[Desk basics](/wiki/a)');
	});
});

describe('toggleLines', () => {
	it('makes the cursor line a heading and back again', () => {
		const on = toggleLines(at('Intro\nSetting up', 8), 'h2');
		expect(on.value).toBe('Intro\n## Setting up');
		expect(toggleLines(at(on.value, on.start), 'h2').value).toBe('Intro\nSetting up');
	});
	it('switches a heading level', () => {
		expect(toggleLines(at('## Title', 3), 'h3').value).toBe('### Title');
	});
	it('numbers several selected lines and skips blank ones', () => {
		const r = toggleLines(at('Plug in\n\nSwitch on\nCheck', 0, 24), 'ol');
		expect(r.value).toBe('1. Plug in\n\n2. Switch on\n3. Check');
	});
	it('takes bullets off when every line has one', () => {
		expect(toggleLines(at('- a\n- b', 0, 7), 'ul').value).toBe('a\nb');
	});
	it('keeps indentation on nested lines', () => {
		expect(toggleLines(at('  sub item', 4), 'ul').value).toBe('  - sub item');
	});
});

describe('lineButton', () => {
	it('puts a starter on an empty line', () => {
		const r = lineButton(at('Intro\n\n', 7), 'ol');
		expect(parseWiki(r.value).blocks.at(-1)).toMatchObject({ t: 'steps' });
		expect(sel(r)).toBe('First step');
	});
	it('turns existing text into a heading', () => {
		expect(lineButton(at('Setting up', 3), 'h2').value).toBe('## Setting up');
	});
	it('knows a blank line from a text line', () => {
		expect(onBlankLine(at('a\n\nb', 2))).toBe(true);
		expect(onBlankLine(at('a\n\nb', 1))).toBe(false);
		expect(onBlankLine(at('a\n\nb', 2, 3))).toBe(false);
	});
});

describe('diffRange', () => {
	it('finds the smallest replacement', () => {
		expect(diffRange('hello big world', 'hello small world')).toEqual({
			from: 6,
			to: 9,
			insert: 'small'
		});
	});
	it('handles a pure insert and a pure delete', () => {
		expect(diffRange('ab', 'aXb')).toEqual({ from: 1, to: 1, insert: 'X' });
		expect(diffRange('aXb', 'ab')).toEqual({ from: 1, to: 2, insert: '' });
	});
	it('applying the range gives the new text', () => {
		const a = 'one two three';
		const b = 'one 2 three';
		const d = diffRange(a, b);
		expect(a.slice(0, d.from) + d.insert + a.slice(d.to)).toBe(b);
	});
});
