import { describe, expect, it } from 'vitest';
import { focusNav } from '#lib/team-focus.js';
import { SHELVED_NAV } from '#lib/team.js';
import { places, placesFrom } from './places.js';
import type { HomeInput } from './types.js';

const nav = (roles: string[]) =>
	focusNav({ roles: roles as never, focusOn: true, chatOn: true }).sections;

describe('home places', () => {
	it('lists the menu’s places, never home itself or the foot utilities', () => {
		const tiles = placesFrom(nav(['volunteer', 'av:member']));
		const hrefs = tiles.map((t) => t.href);
		expect(hrefs).toContain('/my/schedule/next');
		expect(hrefs).toContain('/my/learn');
		expect(hrefs).not.toContain('/my');
		expect(hrefs).not.toContain('/my/settings');
		expect(hrefs).not.toContain('/my/details');
		expect(new Set(hrefs).size).toBe(hrefs.length);
	});

	it('never brings back a shelved page', () => {
		const hrefs = placesFrom(nav(['coordinator', 'av:member'])).map((t) => t.href);
		for (const shelved of SHELVED_NAV) expect(hrefs).not.toContain(shelved);
	});

	it('every tile says what is there', () => {
		for (const t of placesFrom(nav(['volunteer', 'av:member']))) {
			expect(t.label).not.toBe('');
			expect(t.blurb, t.href).not.toBe('');
		}
	});

	it('puts the leaders’ area first for someone who has one', () => {
		const tiles = placesFrom(nav(['coordinator', 'av:member']), {
			leaders: { href: '/admin', label: 'Leaders' }
		});
		expect(tiles[0]).toMatchObject({ href: '/admin', label: 'Leaders' });
		expect(placesFrom(nav(['volunteer', 'av:member'])).some((t) => t.href === '/admin')).toBe(
			false
		);
	});

	it('counts unread chat on the chat tile only, and never a zero', () => {
		const tiles = placesFrom(nav(['volunteer', 'av:member']), { chatUnread: 4 });
		const chat = tiles.find((t) => t.href === '/my/chat');
		expect(chat).toMatchObject({ count: 4, countWord: 'unread' });
		expect(tiles.filter((t) => t.count > 0)).toHaveLength(1);
		const none = placesFrom(nav(['volunteer', 'av:member']), { chatUnread: 0 });
		expect(none.every((t) => t.count === 0 && t.countWord === '')).toBe(true);
	});

	it('steps aside during a live run', () => {
		const input = (live: unknown) => ({ data: { live } }) as unknown as HomeInput;
		expect(places.build(input(null), 'av')).toEqual({ kind: 'places' });
		expect(places.build(input({ id: 'run' }), 'av')).toBeNull();
	});
});
