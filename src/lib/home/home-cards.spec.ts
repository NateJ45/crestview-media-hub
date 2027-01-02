// The quiet cards on home: at most four, each only with something real to say.
import { describe, expect, it } from 'vitest';
import {
	dueWords,
	homeCards,
	homeStart,
	shortDay,
	type HomeCardsInput,
	type HomeStep,
	worshipCards
} from './home-cards';

const none: HomeCardsInput = {
	step: null,
	assigned: [],
	news: null,
	todos: [],
	links: [
		{ label: 'Guides', href: '/wiki' },
		{ label: 'Gear and kit', href: '/my/gear' }
	],
	today: '2026-12-15'
};
const step: HomeStep = { title: 'Mic check', label: 'Sound', job: 'sound', done: 3, total: 5 };
const news = { slug: 'hello', title: 'Hello team', by: 'Pat', publishedAt: '2026-12-14T09:00:00Z' };
const todos = [
	{ id: 'a', title: 'Coil the cables', due: '2026-12-14' },
	{ id: 'b', title: 'Label the mics', due: null },
	{ id: 'c', title: 'Third one', due: null }
];

describe('homeCards', () => {
	it('draws nothing but the plain links when there is nothing else', () => {
		expect(homeCards(none).map((c) => c.id)).toEqual(['links']);
		expect(homeCards({ ...none, links: [] })).toEqual([]);
	});
	it('words the next path step with a plain progress figure', () => {
		const [c] = homeCards({ ...none, step });
		expect(c).toMatchObject({ id: 'learn', title: 'Mic check', href: '/my/learn/paths?job=sound' });
		expect(c.meta).toBe('Next in your Sound path, 3 of 5');
	});
	it('says "Start here" for a job they are on before they are trained on it', () => {
		const on = { ...step, job: 'pro' as const, label: 'ProPresenter', on: '2026-12-20', done: 1 };
		expect(homeCards({ ...none, step: on })[0]).toMatchObject({
			label: 'Start here',
			action: 'Continue'
		});
		expect(homeCards({ ...none, step: { ...on, done: 0 } })[0].action).toBe('Start');
		expect(homeStart(on)).toEqual({
			date: '2026-12-20',
			href: '/my/learn/paths?job=pro',
			text: 'learn ProPresenter, 1 of 5 done'
		});
		expect(homeStart({ ...step, on: '2026-12-20', done: 0 })?.text).toBe(
			'learn the sound desk in 5 steps'
		);
		expect(homeStart(step)).toBeNull();
		expect(homeStart(null)).toBeNull();
	});
	it('lets learning given to them take the card, soonest due first', () => {
		const [c] = homeCards({
			...none,
			step,
			assigned: [
				{ title: 'Later', detail: '', dueWords: '', href: '/b', due: '2026-12-30' },
				{
					title: 'Sooner',
					detail: '1 of 5 steps',
					dueWords: 'Due 20 Dec',
					href: '/a',
					due: '2026-12-20'
				}
			]
		});
		expect(c).toMatchObject({ title: 'Sooner', href: '/a', action: 'Continue' });
		expect(c.meta).toBe('1 of 5 steps, Due 20 Dec');
	});
	it('puts learning with no due date after learning that has one', () => {
		const [c] = homeCards({
			...none,
			assigned: [
				{ title: 'Whenever', detail: '', dueWords: '', href: '/w', due: '' },
				{ title: 'By Friday', detail: '', dueWords: 'Due 25 Dec', href: '/f', due: '2026-12-25' }
			]
		});
		expect(c).toMatchObject({ title: 'By Friday', href: '/f' });
	});
	it('shows news with who and when, and keeps the week to two lines', () => {
		const cards = homeCards({ ...none, news, todos });
		expect(cards.map((c) => c.id)).toEqual(['news', 'week', 'links']);
		expect(cards[0].meta).toBe('Pat, 14 Dec');
		expect(cards[1].lines).toHaveLength(2);
		expect(cards[1].lines?.[0].meta).toBe('Overdue');
	});
	it('leaves the links out once three cards say something, and never exceeds four', () => {
		const cards = homeCards({ ...none, step, news, todos });
		expect(cards.map((c) => c.id)).toEqual(['learn', 'news', 'week']);
		expect(cards.length).toBeLessThanOrEqual(4);
	});
});

describe('words', () => {
	it('short days and due words', () => {
		expect(shortDay('2026-01-03')).toBe('3 Jan');
		expect(shortDay('nope')).toBe('');
		expect(dueWords(null, '2026-12-15')).toBe('');
		expect(dueWords('2026-12-15', '2026-12-15')).toBe('Due today');
		expect(dueWords('2026-12-20', '2026-12-15')).toBe('Due 20 Dec');
	});
});

describe('worshipCards', () => {
	const none = {
		news: null,
		course: null,
		playlists: [],
		orderHref: '/o',
		hasOrder: false,
		links: [{ label: 'Guides', href: '/wiki' }]
	};
	it('is links only when there is nothing else to say', () => {
		expect(worshipCards(none).map((c) => c.id)).toEqual(['links']);
	});
	it('draws news, the course and this week, and then no links card', () => {
		const out = worshipCards({
			...none,
			news: { slug: 'a', title: 'Advent songs', by: 'Pat', publishedAt: '2026-12-10T10:00:00Z' },
			course: { slug: 'band', title: 'Band and booth', lessons: 5 },
			hasOrder: true,
			playlists: [{ label: 'Contemporary', url: 'https://example.com/p' }]
		});
		expect(out.map((c) => c.id)).toEqual(['learn', 'news', 'week']);
		expect(out[2].lines).toHaveLength(2);
	});
	it('says nothing at all with nothing to link to', () => {
		expect(worshipCards({ ...none, links: [] })).toEqual([]);
	});
});
