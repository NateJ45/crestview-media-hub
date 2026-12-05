// Home module 11, Chat (build B): counts and the newest announcement, null when empty, never a zero,
// never during a live run, and never ahead of the greeting. A fixed clock, placeholder names.
import { describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { cellsFor, modulesFor } from './index.js';
import { ORDERS } from './persona.js';
import type { ChatHomeFacts, HomeData, HomeInput, HomePerson } from './types.js';

const NOW = new Date('2026-12-02T15:00:00Z');
const person = (roles: AnyRole[] = ['volunteer']): HomePerson => ({
	rota: 'Sam Placeholder',
	roles,
	teams: [{ team: 'av', level: 'member', derived: true }]
});
const base = (over: Partial<HomeData> = {}): HomeData => ({
	today: '2026-12-02',
	live: false,
	next: null,
	welcome: false,
	deskPosts: 0,
	since: '2026-11-25T00:00:00.000Z',
	quietBefore: false,
	news: [],
	recapNew: null,
	guides: [],
	courses: [],
	welcomed: [],
	shoots: [],
	posts: [],
	photos: [],
	recap: null,
	together: { sundays: 0, posts: 0, lessons: 0, shoots: 0 },
	helpCards: 0,
	setUp: null,
	resume: null,
	nexts: [],
	...over
});
const facts = (over: Partial<ChatHomeFacts> = {}): ChatHomeFacts => ({
	mentions: 0,
	replies: 0,
	dms: 0,
	announcement: null,
	href: '/my/chat',
	...over
});
const view = (data: HomeData, p = person()) => {
	const input: HomeInput = { person: p, now: NOW, data };
	const v = modulesFor(input).find((m) => m.id === 'chat')?.view;
	return v?.kind === 'chat' ? v : null;
};

describe('home Chat card', () => {
	it('says nothing when chat has nothing waiting', () => {
		expect(view(base({ chat: null }))).toBeNull();
		expect(view(base({ chat: facts() }))).toBeNull();
		expect(view(base())).toBeNull();
	});

	it('words each count as a phrase and never draws a zero', () => {
		const v = view(base({ chat: facts({ mentions: 2, replies: 1, dms: 0 }) }));
		expect(v?.phrases).toEqual(['2 mentions', '1 reply']);
		const one = view(base({ chat: facts({ dms: 1 }) }));
		expect(one?.phrases).toEqual(['1 direct message']);
	});

	it('shows the latest announcement even with no counts', () => {
		const a = {
			who: 'Pat',
			words: 'Rehearsal moves to Thursday',
			place: 'In AV',
			at: '2026-12-01T10:00:00.000Z',
			href: '/my/chat/r/team%3Aav#m5',
			unread: true
		};
		const v = view(base({ chat: facts({ announcement: a }) }));
		expect(v?.phrases).toEqual([]);
		expect(v?.announcement?.who).toBe('Pat');
		expect(v?.href).toBe('/my/chat');
	});

	it('is not drawn during a live run', () => {
		expect(view(base({ live: true, chat: facts({ mentions: 3 }) }))).toBeNull();
	});

	it('sits after the greeting in every persona that has it, and a card takes its cell', () => {
		for (const order of Object.values(ORDERS)) {
			const at = order.indexOf('chat');
			if (at >= 0) expect(at).toBeGreaterThan(order.indexOf('greeting'));
		}
		const m = modulesFor({
			person: person(),
			now: NOW,
			data: base({ chat: facts({ mentions: 1 }) })
		});
		expect(cellsFor(m, { hasLater: false, hasNeeds: false }).some((c) => c.key === 'chat')).toBe(
			true
		);
	});
});
