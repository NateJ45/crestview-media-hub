// The quick switcher's matching and order (src/lib/chat-jump.ts). Placeholder names only.
import { describe, expect, it } from 'vitest';
import {
	emptyOrder,
	fuzzyScore,
	noteVisit,
	parseJump,
	previousVisit,
	rankJump,
	type JumpOption
} from './chat-jump';

const o = (key: string, label: string, over: Partial<JumpOption> = {}): JumpOption => ({
	key,
	kind: 'room',
	label,
	group: '',
	unread: 0,
	mentions: 0,
	sem: 'chat-room-av',
	href: `/my/chat/r/${key}`,
	...over
});
const person = (pid: string, label: string): JumpOption =>
	o(`person:${pid}`, label, { kind: 'person', pid, group: 'Person', href: undefined });

const keys = (r: { option: JumpOption }[]) => r.map((x) => x.option.key);

describe('parseJump', () => {
	it('reads @ as people and # as rooms', () => {
		expect(parseJump('@ sam')).toEqual({ mode: 'people', words: 'sam' });
		expect(parseJump('#av')).toEqual({ mode: 'rooms', words: 'av' });
		expect(parseJump('  plain words ')).toEqual({ mode: 'all', words: 'plain words' });
	});
});

describe('fuzzyScore', () => {
	it('needs the letters in order, in any case', () => {
		expect(fuzzyScore('avt', 'AV Team')).not.toBeNull();
		expect(fuzzyScore('tva', 'AV Team')).toBeNull();
		expect(fuzzyScore('', 'anything')).toBe(0);
	});
	it('puts the start of a word before the middle of one', () => {
		const start = fuzzyScore('te', 'AV Team')!;
		const middle = fuzzyScore('ea', 'AV Team')!;
		expect(start).toBeGreaterThan(middle);
	});
	it('puts a name that opens with the letters first of all', () => {
		expect(fuzzyScore('av', 'AV Team')!).toBeGreaterThan(fuzzyScore('av', 'Leaders av')!);
	});
});

describe('typing a query', () => {
	const options = [
		o('team:av', 'AV Team'),
		o('team:creative', 'Creative'),
		o('leaders', 'Leaders'),
		o('dm:1', 'Pat', { kind: 'dm', pid: 'p1', group: 'Direct message' }),
		person('p2', 'Sam L.'),
		person('p3', 'Pat K.')
	];
	it('matches rooms, direct messages and people together', () => {
		expect(keys(rankJump(options, 'pa'))).toEqual(['dm:1', 'person:p3']);
		expect(keys(rankJump(options, 'sam'))).toEqual(['person:p2']);
	});
	it('@ limits to people (and direct messages with one), # to rooms', () => {
		expect(keys(rankJump(options, '@'))).toEqual(['dm:1', 'person:p2', 'person:p3']);
		expect(keys(rankJump(options, '@pat'))).toEqual(['dm:1', 'person:p3']);
		expect(keys(rankJump(options, '#t'))).toEqual(['team:av', 'team:creative']);
		expect(keys(rankJump(options, '#pat'))).toEqual([]);
	});
	it('says nothing for a query nothing matches', () => {
		expect(rankJump(options, 'zzz')).toEqual([]);
	});
	it('breaks a tie toward a room that names you, then one with unread', () => {
		const tied = [
			o('a', 'Music', {}),
			o('b', 'Music', { unread: 2 }),
			o('c', 'Music', { unread: 1, mentions: 1 })
		];
		expect(keys(rankJump(tied, 'music'))).toEqual(['c', 'b', 'a']);
	});
});

describe('the empty list', () => {
	const options = [
		o('team:av', 'AV Team', { lastAt: '2026-12-10T10:00:00Z' }),
		o('team:creative', 'Creative', { unread: 3, lastAt: '2026-12-10T09:00:00Z' }),
		o('leaders', 'Leaders', { unread: 1, mentions: 1, lastAt: '2026-12-09T09:00:00Z' }),
		o('room:music', 'Music', { unread: 5, muted: true, lastAt: '2026-12-10T11:00:00Z' }),
		o('mentions', 'Mentions and replies', { kind: 'page', href: '/my/chat/mentions' }),
		person('p2', 'Sam L.')
	];
	it('leads with the room you were in, then what names you, then unread, then the rest', () => {
		const r = emptyOrder(options.slice(0, 5), {
			previous: 'team:av',
			visited: ['room:music'],
			current: 'team:creative'
		});
		expect(keys(r)).toEqual(['team:av', 'leaders', 'room:music', 'mentions']);
		expect(r[0].previous).toBe(true);
	});
	it('never lifts a muted room by its unread count', () => {
		const r = emptyOrder(options.slice(0, 5), { current: null });
		expect(keys(r).indexOf('room:music')).toBeGreaterThan(keys(r).indexOf('team:creative'));
	});
	it('leaves out the room you are in, and people unless asked for', () => {
		const r = rankJump(options, '', { current: 'team:av', previous: 'team:creative' });
		expect(keys(r)[0]).toBe('team:creative');
		expect(keys(r)).not.toContain('team:av');
		expect(keys(r)).not.toContain('person:p2');
	});
	it('Enter straight after opening is the first row: the previous room', () => {
		const visited = noteVisit(noteVisit(noteVisit([], 'team:av'), 'leaders'), 'team:creative');
		const previous = previousVisit(visited, 'team:creative');
		expect(previous).toBe('leaders');
		expect(
			rankJump(options, '', { previous, visited, current: 'team:creative' })[0].option.key
		).toBe('leaders');
	});
});

describe('visits', () => {
	it('keeps each room once, newest first, and a short list', () => {
		let v: string[] = [];
		for (const r of ['a', 'b', 'a', 'c']) v = noteVisit(v, r);
		expect(v).toEqual(['c', 'a', 'b']);
		for (let i = 0; i < 30; i++) v = noteVisit(v, `r${i}`);
		expect(v).toHaveLength(12);
		expect(previousVisit(['x'], 'x')).toBeNull();
	});
});
