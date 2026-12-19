// The order list's pure rules: the lines, the typed row, the history's words and one item in two
// services (order-rows, order-typing, order-history, order-twins). Placeholder names only.
import { describe, expect, it } from 'vitest';
import type { ServiceOrder } from './content/order.js';
import { changesBetween, historyTitle, versionSig } from './order-history.js';
import { colsOf, gridStyle, linesOf, orderTotal, startsSection, viewWords } from './order-rows.js';
import { copyTwin, followTwins } from './order-twins.js';
import { insertBefore, readTyped, renameSection, takeCode, typedItem } from './order-typing.js';
import type { ServiceItem } from './service-order.js';

const item = (id: string, over: Partial<ServiceItem> = {}): ServiceItem => ({
	...typedItem({ kind: 'item', length: 0, title: id }, 'Gathering'),
	id,
	...over
});

describe('the lines', () => {
	const order = (length: number): ServiceOrder => ({
		service: 'Contemporary',
		jobs: [],
		sections: [
			{
				title: 'Gathering',
				items: [
					{ title: 'Welcome', kind: 'talk', cues: {}, who: 'Pat', length },
					{ title: 'Amber Hills', kind: 'song', cues: {}, notes: { av: 'Track' } }
				]
			},
			{ title: 'The Word', items: [{ title: 'Sermon', kind: 'word', cues: {} }] }
		]
	});
	it('works starts out from the lengths, and draws none when nothing has a length', () => {
		expect(linesOf(order(300), 540).map((l) => l.start)).toEqual(['9:00 am', '9:05 am', '']);
		expect(linesOf(order(300), null)[1].start).toBe('+5:00');
		expect(linesOf(order(0), 540).every((l) => !l.start)).toBe(true);
		expect(orderTotal(order(0), 540)).toBe('');
		expect(orderTotal(order(300), 540)).toContain('ending about 9:05');
	});
	it('heads each part once and leaves empty columns out', () => {
		const lines = linesOf(order(0), 540);
		expect(lines.map((_, i) => startsSection(lines, i))).toEqual([true, false, true]);
		expect(colsOf(lines)).toEqual({ start: false, length: false, who: true, notes: true });
		expect(gridStyle(colsOf(lines))).not.toContain('start');
		expect(viewWords({ title: 'Contemporary', time: '9:00 am' })).toBe('Contemporary, 9:00 am');
	});
});

describe('the row that is always ready', () => {
	it('reads a length and a code, in either order', () => {
		expect(readTyped('5:00 Welcome')).toEqual({ kind: 'item', length: 300, title: 'Welcome' });
		expect(readTyped('s Amber Hills')).toEqual({ kind: 'song', length: 0, title: 'Amber Hills' });
		expect(readTyped('4:30 m Countdown')).toEqual({
			kind: 'media',
			length: 270,
			title: 'Countdown'
		});
		expect(readTyped('h The Word').kind).toBe('heading');
	});
	it('keeps words and numbers that only look like codes', () => {
		expect(readTyped('Sermon')).toMatchObject({ kind: 'item', title: 'Sermon' });
		expect(readTyped('23 Psalm')).toMatchObject({ length: 0, title: '23 Psalm' });
		expect(readTyped('s of old', 'song').title).toBe('s of old');
		expect(takeCode('5:00 s ')).toEqual({ kind: 'song', text: '5:00 ' });
		expect(takeCode('s')).toBeNull();
	});
	it('links a song by its title, adds in the middle and renames one part only', () => {
		const song = typedItem({ kind: 'song', length: 0, title: 'amber hills' }, 'Gathering', [
			{ id: 's1', title: 'Amber Hills' }
		]);
		expect(song).toMatchObject({ kind: 'song', songId: 's1', setlistId: null });
		const list = [item('a'), item('b'), item('c', { section: 'Sending' }), item('d')];
		expect(insertBefore(list, 'b', item('x')).map((i) => i.id)).toEqual(['a', 'x', 'b', 'c', 'd']);
		expect(insertBefore(list, null, item('x')).at(-1)!.id).toBe('x');
		expect(renameSection(list, 'b', ' The  Word ').map((i) => i.section)).toEqual([
			'Gathering',
			'The Word',
			'Sending',
			'Gathering'
		]);
		expect(renameSection(list, 'b', ' ')).toEqual(list);
	});
});

describe('what changed, in words', () => {
	it('calls the fewest items moved and names every other change', () => {
		const was = [item('a'), item('b'), item('c')];
		expect(changesBetween(was, [item('c'), item('a'), item('b')])).toEqual(['Moved c']);
		expect(
			changesBetween(was, [
				item('a', { length: 120, who: 'Pat' }),
				item('b', { title: 'New', notes: { av: 'Track' } })
			])
		).toEqual([
			'a: length 2:00',
			'a: led by Pat',
			'Renamed b to New',
			expect.stringMatching(/^New: .* note added$/),
			'Removed c'
		]);
	});
	it('ignores removed items and links when two versions read the same', () => {
		expect(versionSig([item('a', { twin: 't' }), item('b', { archived: true })])).toBe(
			versionSig([item('a')])
		);
		expect(historyTitle({ kind: 'save', changes: ['Moved c'] })).toBe('Moved c');
		expect(historyTitle({ kind: 'save', changes: ['Moved c', 'Removed b'] })).toBe('2 changes');
	});
});

describe('one item in two services', () => {
	it('copies it after the nearest shared item, and lets only what changed follow', () => {
		const here = [item('a', { twin: 't1' }), item('b', { who: 'Pat' })];
		const there = [item('p', { twin: 't1', section: 'Opening' }), item('q')];
		const out = copyTwin(here, { ...here[1], twin: 't2' }, there, '', () => 'n');
		expect(out.map((i) => i.id)).toEqual(['p', 'n', 'q']);
		expect(out[1]).toMatchObject({ section: 'Opening', who: 'Pat', twin: 't2' });
		const was = [item('b', { twin: 't2', who: 'Pat' })];
		const now = [item('b', { twin: 't2', who: 'Sam', section: 'Elsewhere' })];
		expect(followTwins(was, now, out)![1]).toMatchObject({ who: 'Sam', section: 'Opening' });
		expect(followTwins(was, was, out)).toBeNull();
		expect(followTwins(was, [], out)).toBeNull();
	});
});
