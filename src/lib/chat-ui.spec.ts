// The chat screens' pure helpers added with the 2026-12-05 redesign: room tiles and writer tints.
import { describe, expect, it } from 'vitest';
import { panelRooms, roomSem, toneOf } from './chat-ui';
import { SEMANTICS } from './semantics';

describe('panelRooms', () => {
	const r = (id: string, unread: number, lastAt: string, more = {}) => ({
		id,
		label: id,
		unread,
		lastAt,
		...more
	});
	it('puts unread first, then the newest, rooms and direct messages together', () => {
		const out = panelRooms(
			[r('av', 0, '2026-12-03'), r('everyone', 2, '2026-12-01')],
			[r('dm-sam', 0, '2026-12-04'), r('dm-pat', 1, '2026-12-02')]
		);
		expect(out.map((x) => x.id)).toEqual(['dm-pat', 'everyone', 'dm-sam', 'av']);
		expect(out[0]).toEqual({ id: 'dm-pat', label: 'dm-pat', dm: true, unread: 1 });
	});
	it('leaves hidden messages and rooms read by oversight to the Chat page', () => {
		const out = panelRooms(
			[r('youth', 3, '2026-12-03', { overseen: true })],
			[r('dm-sam', 0, '2026-12-04', { hidden: true })]
		);
		expect(out).toEqual([]);
	});
});

describe('roomSem', () => {
	it('gives every kind of room a tile that exists in the semantics map', () => {
		const keys = [
			roomSem({ kind: 'team', team: 'av' }),
			roomSem({ kind: 'custom', team: 'creative' }),
			roomSem({ kind: 'team', team: 'worship' }),
			roomSem({ kind: 'team', team: 'youth' }),
			roomSem({ kind: 'leaders', team: null }),
			roomSem({ kind: 'custom', team: null }),
			roomSem({ kind: 'sunday', team: 'av' }),
			roomSem({ kind: 'ask', team: null })
		];
		expect(keys).toEqual([
			'chat-room-av',
			'chat-room-creative',
			'chat-room-worship',
			'chat-room-youth',
			'chat-room-leaders',
			'chat-room-everyone',
			'chat-room-crew',
			'chat-room-ask'
		]);
		for (const k of keys) expect(k in SEMANTICS).toBe(true);
	});
});

describe('toneOf', () => {
	it('is stable for a name and ignores case', () => {
		expect(toneOf('Sam')).toBe(toneOf('sam'));
		expect(toneOf('Pat')).toBe(toneOf('Pat'));
	});
	it('never picks a status colour', () => {
		for (const n of ['Sam', 'Pat', 'Jordan', 'Alex', 'Riley', 'Casey', 'Morgan', 'Taylor'])
			expect(['ok', 'warn', 'neutral']).not.toContain(toneOf(n));
	});
});
