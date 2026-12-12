// The message bar's suggestions (src/lib/chat-suggest.ts): which trigger is open, how people are
// ranked, emoji and command matching, the emoticons that turn into emoji, and the room tokens.
import { describe, expect, it } from 'vitest';
import {
	firstOf,
	matchRank,
	roomTokens,
	suggestCommands,
	suggestEmoji,
	suggestPeople,
	suggestRooms,
	triggerAt,
	turnEmoticon
} from './chat-suggest';
import type { RoomItem } from './chat-ui';

describe('triggerAt', () => {
	it('opens @ at the start, after a space and after a bracket, not inside a word', () => {
		expect(triggerAt('@sa', 3)).toMatchObject({ kind: '@', query: 'sa', start: 0 });
		expect(triggerAt('hi @', 4)).toMatchObject({ kind: '@', query: '', start: 3 });
		expect(triggerAt('(@Pa', 4)).toMatchObject({ kind: '@', query: 'Pa' });
		expect(triggerAt('mail pat@ex', 11)).toBeNull();
	});
	it('opens # for rooms and : for emoji only after two letters', () => {
		expect(triggerAt('see #av', 7)).toMatchObject({ kind: '#', query: 'av', start: 4 });
		expect(triggerAt('nice :th', 8)).toMatchObject({ kind: ':', query: 'th' });
		expect(triggerAt('nice :t', 7)).toBeNull();
		expect(triggerAt('at 10:30', 8)).toBeNull();
		expect(triggerAt('https://x', 6)).toBeNull();
	});
	it('opens / only for the command name at the very start', () => {
		expect(triggerAt('/po', 3)).toMatchObject({ kind: '/', query: 'po', start: 0 });
		expect(triggerAt('/', 1)).toMatchObject({ kind: '/', query: '' });
		expect(triggerAt('a /po', 5)).toBeNull();
		expect(triggerAt('/poll what | a', 14)).toBeNull();
	});
	it('follows the caret, not the end of the text', () => {
		expect(triggerAt('@sa and more', 3)).toMatchObject({ kind: '@', query: 'sa' });
	});
});

describe('matchRank', () => {
	it('puts the start of a name (or of a later word in it) before the middle', () => {
		expect(matchRank('Samantha', 'sam')).toBe(0);
		expect(matchRank('Pat Smith', 'sm')).toBe(0);
		expect(matchRank('Rosa', 'os')).toBe(1);
		expect(matchRank('Rosa', 'zz')).toBeNull();
		expect(matchRank('Rosa', '')).toBe(0);
	});
});

const people = [
	{ name: 'Sam L.', pid: 'a' },
	{ name: 'Pat K.', pid: 'b' },
	{ name: 'Casey F.', pid: 'c' },
	{ name: 'Rosa M.', pid: 'd' },
	{ name: 'Alex T.', pid: 'e' }
];

describe('suggestPeople', () => {
	it('lists the room A to Z with the start of a name before the middle', () => {
		const rows = suggestPeople(people, 'a');
		expect(rows.filter((r) => r.kind === 'person').map((r) => (r as any).insert)).toEqual([
			'Alex',
			'Casey',
			'Pat',
			'Rosa',
			'Sam'
		]);
	});
	it('puts people who wrote here lately first among equals, newest first', () => {
		const rows = suggestPeople(people, '', { recent: ['Rosa', 'Pat'] });
		expect(rows.slice(0, 3).map((r) => (r as any).insert)).toEqual(['Rosa', 'Pat', 'Alex']);
	});
	it('never offers the writer, and caps people at eight', () => {
		const many = Array.from({ length: 12 }, (_, i) => ({ name: `Name${i}`, pid: `p${i}` }));
		const rows = suggestPeople([...many, { name: 'Me X.', pid: 'me' }], '', { me: 'me' });
		expect(rows.filter((r) => r.kind === 'person')).toHaveLength(8);
		expect(rows.some((r) => r.kind === 'person' && r.insert === 'Me')).toBe(false);
	});
	it('adds @leaders for everyone and @room only for a leader', () => {
		const plain = suggestPeople(people, '');
		expect(plain.filter((r) => r.kind === 'group').map((r) => (r as any).insert)).toEqual([
			'leaders'
		]);
		const lead = suggestPeople(people, '', { mayRoom: true });
		expect(lead.filter((r) => r.kind === 'group').map((r) => (r as any).insert)).toEqual([
			'room',
			'leaders'
		]);
		expect(suggestPeople(people, 'ro', { mayRoom: true }).some((r) => r.kind === 'group')).toBe(
			true
		);
		expect(suggestPeople(people, 'zz', { mayRoom: true })).toEqual([]);
	});
	it('takes the first name as what goes after the @', () => {
		expect(firstOf('Pat K.')).toBe('Pat');
	});
});

const room = (over: Partial<RoomItem>): RoomItem => ({
	id: 'team:av',
	kind: 'team',
	team: 'av',
	label: 'AV',
	unread: 0,
	lastAt: null,
	overseen: false,
	...over
});

describe('suggestRooms', () => {
	it('lists only rooms that can be linked, name start first', () => {
		const rooms = [
			room({}),
			room({ id: 'room:x', kind: 'custom', label: 'Avatar' }),
			room({ id: 'room:y', kind: 'custom', label: 'Slides AV' }),
			room({ id: 'dm:1', kind: 'dm', label: 'Pat' }),
			room({ id: 'ask:1', kind: 'ask', label: 'Ask' })
		];
		expect(suggestRooms(rooms, 'av').map((r) => r.room.label)).toEqual([
			'AV',
			'Avatar',
			'Slides AV'
		]);
		expect(suggestRooms(rooms, '').some((r) => r.room.kind === 'dm')).toBe(false);
	});
	it('turns only the rooms that were picked into tokens, whole words only', () => {
		const picked = new Map([['AV', 'team:av']]);
		expect(roomTokens('see #AV and #AVX', picked)).toBe('see [room:team:av] and #AVX');
		expect(roomTokens('#AV', new Map())).toBe('#AV');
	});
});

describe('suggestEmoji', () => {
	it('waits for two letters and finds by name', () => {
		expect(suggestEmoji('t')).toEqual([]);
		const rows = suggestEmoji('thumbs');
		expect(rows.length).toBeGreaterThan(0);
		expect(rows[0].code.startsWith('thumbs')).toBe(true);
	});
	it('puts frequent emoji and team emoji ahead at the same rank', () => {
		const base = suggestEmoji('face');
		const starts = base.filter((r) => r.code.startsWith('face'));
		const last = starts[starts.length - 1].value;
		expect(starts[0].value).not.toBe(last);
		expect(suggestEmoji('face', { frequent: [last] })[0].value).toBe(last);
		const team = suggestEmoji('amen', { team: [{ code: 'amen', label: 'Amen' }] });
		expect(team[0]).toMatchObject({ value: ':amen:', code: 'amen' });
	});
	it('shows at most eight', () => {
		expect(suggestEmoji('face').length).toBeLessThanOrEqual(8);
	});
});

describe('suggestCommands', () => {
	it('lists every command for a bare slash and filters as you type', () => {
		expect(suggestCommands('').length).toBeGreaterThanOrEqual(8);
		const p = suggestCommands('po');
		expect(p[0]).toMatchObject({ name: 'poll' });
		expect(p[0].hint).toContain('<question>');
		expect(suggestCommands('zzz')).toEqual([]);
	});
});

describe('turnEmoticon', () => {
	it('turns an emoticon into its emoji when a space follows, and keeps the way back', () => {
		const t = turnEmoticon('great :) ', 9);
		expect(t?.text).toBe('great 🙂 ');
		expect(t?.undo).toEqual({ text: 'great :) ', caret: 9 });
		expect(turnEmoticon('<3 ', 3)?.text).toBe('❤️ ');
		expect(turnEmoticon(';) ok', 3)?.text).toBe('😉 ok');
	});
	it('leaves words and the middle of a word alone', () => {
		expect(turnEmoticon('hello ', 6)).toBeNull();
		expect(turnEmoticon('a:) ', 4)).toBeNull();
		expect(turnEmoticon(':)', 2)).toBeNull();
	});
});
