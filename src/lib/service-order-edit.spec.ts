// The order editor's own rules (slice 8): moving a row by button and by keyboard, lengths typed
// as minutes, and the running time.
import { describe, expect, it } from 'vitest';
import type { ServiceItem } from './service-order.js';
import {
	blankItem,
	clockWords,
	insertAfter,
	lengthWords,
	minutesOf,
	moveItem,
	moveItemTo,
	moveKey,
	parseLength,
	runningTimes,
	totalLength,
	totalWords
} from './service-order-edit.js';

let n = 0;
const item = (title: string, section: string, length = 0, extra: Partial<ServiceItem> = {}) => ({
	...blankItem(section, () => `i${++n}`),
	title,
	length,
	...extra
});

const order = () => {
	n = 0;
	return [
		item('Welcome', 'Gathering', 60),
		item('Hymn', 'Gathering', 240),
		item('Reading', 'Word', 180),
		item('Sermon', 'Word', 1500),
		item('Gone', 'Word', 0, { archived: true })
	];
};

const titles = (items: ServiceItem[]) => items.filter((i) => !i.archived).map((i) => i.title);
const sectionOf = (items: ServiceItem[], title: string) =>
	items.find((i) => i.title === title)!.section;

describe('dropping a row somewhere', () => {
	it("lands before the row it is dropped on, in that row's section", () => {
		const o = order();
		const m = moveItemTo(o, o[3].id, o[1].id);
		expect(titles(m)).toEqual(['Welcome', 'Sermon', 'Hymn', 'Reading']);
		expect(sectionOf(m, 'Sermon')).toBe('Gathering');
	});

	it('goes to the end, into the last section, and keeps removed items at the back', () => {
		const o = order();
		const m = moveItemTo(o, o[0].id, null);
		expect(titles(m)).toEqual(['Hymn', 'Reading', 'Sermon', 'Welcome']);
		expect(sectionOf(m, 'Welcome')).toBe('Word');
		expect(m[m.length - 1].archived).toBe(true);
	});

	it('does nothing when the place is its own', () => {
		const o = order();
		expect(moveItemTo(o, o[2].id, o[3].id).every((i, n) => i === o[n])).toBe(true);
		expect(moveItemTo(o, o[1].id, o[1].id).every((i, n) => i === o[n])).toBe(true);
	});
});

describe('moving a row by button', () => {
	it('swaps with its neighbour inside a section', () => {
		const o = order();
		const m = moveItem(o, o[0].id, 'down');
		expect(titles(m)).toEqual(['Hymn', 'Welcome', 'Reading', 'Sermon']);
	});

	it('crosses a section name first, then swaps', () => {
		const o = order();
		const once = moveItem(o, o[2].id, 'up');
		// Same place, now the last item of Gathering.
		expect(titles(once)).toEqual(['Welcome', 'Hymn', 'Reading', 'Sermon']);
		expect(sectionOf(once, 'Reading')).toBe('Gathering');
		const twice = moveItem(once, o[2].id, 'up');
		expect(titles(twice)).toEqual(['Welcome', 'Reading', 'Hymn', 'Sermon']);
		const back = moveItem(once, o[2].id, 'down');
		expect(sectionOf(back, 'Reading')).toBe('Word');
	});

	it('goes to the top or the bottom, into that section', () => {
		const o = order();
		const top = moveItem(o, o[3].id, 'top');
		expect(titles(top)[0]).toBe('Sermon');
		expect(sectionOf(top, 'Sermon')).toBe('Gathering');
		const bottom = moveItem(o, o[0].id, 'bottom');
		expect(titles(bottom).at(-1)).toBe('Welcome');
		expect(sectionOf(bottom, 'Welcome')).toBe('Word');
	});

	it('does nothing past either end, and keeps removed items', () => {
		const o = order();
		expect(titles(moveItem(o, o[0].id, 'up'))).toEqual(titles(o));
		expect(titles(moveItem(o, o[3].id, 'down'))).toEqual(titles(o));
		expect(
			moveItem(o, o[0].id, 'down')
				.filter((i) => i.archived)
				.map((i) => i.title)
		).toEqual(['Gone']);
	});
});

describe('moving a row by keyboard', () => {
	it('reads Alt with the arrows, Home and End, and nothing else', () => {
		expect(moveKey({ key: 'ArrowUp', altKey: true })).toBe('up');
		expect(moveKey({ key: 'ArrowDown', altKey: true })).toBe('down');
		expect(moveKey({ key: 'Home', altKey: true })).toBe('top');
		expect(moveKey({ key: 'End', altKey: true })).toBe('bottom');
		expect(moveKey({ key: 'ArrowUp', altKey: false })).toBeNull();
		expect(moveKey({ key: 'ArrowUp', altKey: true, ctrlKey: true })).toBeNull();
		expect(moveKey({ key: 'a', altKey: true })).toBeNull();
	});

	it('moves the row the key was pressed on', () => {
		const o = order();
		const dir = moveKey({ key: 'ArrowUp', altKey: true })!;
		expect(titles(moveItem(o, o[1].id, dir))).toEqual(['Hymn', 'Welcome', 'Reading', 'Sermon']);
	});
});

describe('adding', () => {
	it('puts a new item after the one asked for, in its section', () => {
		const o = order();
		const added = insertAfter(o, o[0].id, item('New', 'Gathering'));
		expect(titles(added)).toEqual(['Welcome', 'New', 'Hymn', 'Reading', 'Sermon']);
		expect(titles(insertAfter(o, null, item('Last', 'Word'))).at(-1)).toBe('Last');
	});
});

describe('lengths and the running time', () => {
	it('reads minutes as people type them', () => {
		expect(parseLength('4')).toBe(240);
		expect(parseLength('4:30')).toBe(270);
		expect(parseLength('4.5')).toBe(270);
		expect(parseLength('4,5')).toBe(270);
		expect(parseLength('25 min')).toBe(1500);
		expect(parseLength('')).toBe(0);
		expect(parseLength('121')).toBeNull();
		expect(parseLength('soon')).toBeNull();
		expect(parseLength('4:75')).toBeNull();
		expect(lengthWords(270)).toBe('4:30');
		expect(lengthWords(0)).toBe('');
	});

	it('works out each start from the service time and the lengths before it', () => {
		const o = order();
		const t = runningTimes(o, minutesOf('11:00 am'));
		expect([...t.values()]).toEqual(['11:00 am', '11:01 am', '11:05 am', '11:08 am']);
		expect(totalLength(o)).toBe(1980);
		expect(totalWords(totalLength(o))).toBe('33 min');
		expect(clockWords(minutesOf('11:00 am')! + totalLength(o) / 60)).toBe('11:33 am');
		expect(totalWords(3840)).toBe('1 h 4 min');
	});

	it('counts from the start when the service has no time', () => {
		const t = runningTimes(order(), null);
		expect([...t.values()]).toEqual(['+0:00', '+1:00', '+5:00', '+8:00']);
	});

	it('reads clock words both ways', () => {
		expect(minutesOf('9:00 am')).toBe(540);
		expect(minutesOf('12:15 pm')).toBe(735);
		expect(minutesOf('12:05 am')).toBe(5);
		expect(clockWords(735)).toBe('12:15 pm');
		expect(minutesOf(null)).toBeNull();
	});
});
