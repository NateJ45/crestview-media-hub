import { describe, expect, it } from 'vitest';
import {
	isMenuKey,
	keepsNative,
	linkItems,
	linkLabel,
	menuGroups,
	placeAt,
	stepIndex,
	takesLinkMenu,
	typeahead,
	type CtxProbe,
	type LinkProbe
} from './context-menu.js';

const view = { width: 1440, height: 900 };
const size = { width: 240, height: 300 };

describe('context menu: where it opens', () => {
	it('opens down and to the right of the pointer when there is room', () => {
		expect(placeAt({ x: 200, y: 100 }, size, view)).toEqual({
			left: 200,
			top: 100,
			originX: 'left',
			originY: 'top'
		});
	});

	it('flips to the other side of the pointer at the right and bottom edges', () => {
		const p = placeAt({ x: 1400, y: 880 }, size, view);
		expect(p).toEqual({ left: 1160, top: 580, originX: 'right', originY: 'bottom' });
	});

	it('never leaves the window, wherever the pointer is', () => {
		for (const v of [view, { width: 390, height: 844 }, { width: 320, height: 480 }]) {
			for (let x = 0; x <= v.width; x += 37) {
				for (let y = 0; y <= v.height; y += 41) {
					const p = placeAt({ x, y }, size, v);
					expect(p.left).toBeGreaterThanOrEqual(8);
					expect(p.top).toBeGreaterThanOrEqual(8);
					expect(p.left + size.width).toBeLessThanOrEqual(v.width - 8);
					expect(p.top + size.height).toBeLessThanOrEqual(v.height - 8);
				}
			}
		}
	});

	it('pins a menu bigger than the window to the gap instead of going off the top', () => {
		const p = placeAt({ x: 50, y: 400 }, { width: 500, height: 900 }, { width: 390, height: 600 });
		expect(p.left).toBe(8);
		expect(p.top).toBe(8);
	});
});

describe('context menu: the keys', () => {
	it('arrows move and wrap, starting from nothing picked', () => {
		expect(stepIndex('ArrowDown', -1, 4)).toBe(0);
		expect(stepIndex('ArrowUp', -1, 4)).toBe(3);
		expect(stepIndex('ArrowDown', 3, 4)).toBe(0);
		expect(stepIndex('ArrowUp', 0, 4)).toBe(3);
		expect(stepIndex('ArrowDown', 1, 4)).toBe(2);
	});

	it('Home and End jump to the ends', () => {
		expect(stepIndex('Home', 2, 4)).toBe(0);
		expect(stepIndex('End', 0, 4)).toBe(3);
	});

	it('leaves every other key alone, and an empty menu too', () => {
		expect(stepIndex('Enter', 0, 4)).toBeNull();
		expect(stepIndex('a', 0, 4)).toBeNull();
		expect(stepIndex('ArrowDown', 0, 0)).toBeNull();
	});

	const labels = ['Open', 'Open in new tab', 'Copy link', 'Mute for 8 hours', 'Copy text'];

	it('type-ahead goes to the next item that starts with the letter, and round again', () => {
		expect(typeahead(labels, 'c', -1)).toBe(2);
		expect(typeahead(labels, 'c', 2)).toBe(4);
		expect(typeahead(labels, 'c', 4)).toBe(2);
		expect(typeahead(labels, 'cc', 2)).toBe(4);
	});

	it('type-ahead narrows on a longer run and ignores case', () => {
		expect(typeahead(labels, 'copy t', 2)).toBe(4);
		expect(typeahead(labels, 'OPEN I', 0)).toBe(1);
		expect(typeahead(labels, 'mu', 3)).toBe(3);
	});

	it('type-ahead finds nothing quietly', () => {
		expect(typeahead(labels, 'z', 0)).toBeNull();
		expect(typeahead(labels, '', 0)).toBeNull();
		expect(typeahead([], 'a', -1)).toBeNull();
	});

	it('the menu key and Shift+F10 open it; F10 alone does not', () => {
		expect(isMenuKey({ key: 'ContextMenu', shiftKey: false })).toBe(true);
		expect(isMenuKey({ key: 'F10', shiftKey: true })).toBe(true);
		expect(isMenuKey({ key: 'F10', shiftKey: false })).toBe(false);
		expect(isMenuKey({ key: 'Enter', shiftKey: true })).toBe(false);
	});
});

describe('context menu: the browser keeps its own', () => {
	const plain: CtxProbe = {
		shift: false,
		editable: false,
		onSelection: false,
		innerLink: false,
		media: false,
		ownsMedia: false
	};

	it('ours opens on a plain row', () => {
		expect(keepsNative(plain)).toBe(false);
	});

	it('Shift, a field, selected text and a link inside the row all keep the browser menu', () => {
		for (const k of ['shift', 'editable', 'onSelection', 'innerLink'] as const) {
			expect(keepsNative({ ...plain, [k]: true })).toBe(true);
		}
	});

	it('a picture keeps the browser menu unless the row says its pictures are its own', () => {
		expect(keepsNative({ ...plain, media: true })).toBe(true);
		expect(keepsNative({ ...plain, media: true, ownsMedia: true })).toBe(false);
		// Shift still wins on a row that owns its pictures.
		expect(keepsNative({ ...plain, media: true, ownsMedia: true, shift: true })).toBe(true);
	});
});

describe('context menu: what is drawn', () => {
	it('drops what the person may not do and any group left empty', () => {
		const groups = menuGroups({
			label: 'Row',
			groups: [[{ label: 'Open' }, false, null], [undefined, false], null, [{ label: 'Copy link' }]]
		});
		expect(groups.map((g) => g.map((i) => i.label))).toEqual([['Open'], ['Copy link']]);
	});

	it('sets every danger item apart in one last group, in the order given', () => {
		const groups = menuGroups({
			label: 'Message',
			groups: [
				[{ label: 'Hide', danger: true }, { label: 'Reply' }],
				[{ label: 'Copy text' }, { label: 'Take down', danger: true }]
			]
		});
		expect(groups.map((g) => g.map((i) => i.label))).toEqual([
			['Reply'],
			['Copy text'],
			['Hide', 'Take down']
		]);
	});

	it('nothing to offer means no menu at all', () => {
		expect(menuGroups({ label: 'Row', groups: [[false], null] })).toEqual([]);
	});

	it('a link always gets "Open in new tab" and "Copy link", with the full address', () => {
		let copied = '';
		const [tab, copy] = linkItems('/my/chat/r/av', (u) => (copied = u), 'https://hub.example');
		expect(tab).toMatchObject({ label: 'Open in new tab', href: '/my/chat/r/av', newTab: true });
		void copy.onselect?.();
		expect(copied).toBe('https://hub.example/my/chat/r/av');
	});
});

describe('context menu: the hub-wide link rule', () => {
	const nav: LinkProbe = {
		shift: false,
		coarse: false,
		inApp: true,
		leaves: false,
		editable: false,
		onSelection: false,
		media: false,
		inSentence: false,
		optedOut: false
	};

	it('a link to a hub page gets the link menu', () => {
		expect(takesLinkMenu(nav)).toBe(true);
	});

	it('the browser keeps a link in a sentence, a download, another site and a picture', () => {
		expect(takesLinkMenu({ ...nav, inSentence: true })).toBe(false);
		expect(takesLinkMenu({ ...nav, leaves: true })).toBe(false);
		expect(takesLinkMenu({ ...nav, inApp: false })).toBe(false);
		expect(takesLinkMenu({ ...nav, media: true })).toBe(false);
	});

	it('Shift, a field, selected text and an opted-out place keep it too', () => {
		for (const k of ['shift', 'editable', 'onSelection', 'optedOut'] as const) {
			expect(takesLinkMenu({ ...nav, [k]: true })).toBe(false);
		}
	});

	it('a long press on a phone opens ours on a hub link too', () => {
		expect(takesLinkMenu({ ...nav, coarse: true })).toBe(true);
		expect(takesLinkMenu({ ...nav, coarse: true, inSentence: true })).toBe(false);
	});

	it('names the menu after the link, on one line and never long', () => {
		expect(linkLabel('Media Team, hub home', 'ignored')).toBe('Media Team, hub home');
		expect(linkLabel(null, '  My\n\tSundays  ')).toBe('My Sundays');
		expect(linkLabel(null, '')).toBe('This link');
		expect(linkLabel(null, 'x'.repeat(80)).length).toBe(60);
	});
});
