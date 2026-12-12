// The home base's modules (src/lib/home), for each persona in the plan's home table. Pure: no
// D1, a fixed clock, placeholder names. Also the live-run rule and the calm-wording rules.
import { describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import type { Membership, TeamId, TeamLevel } from '#lib/teams.js';
import { greetingLine } from './greeting.js';
import { helloFor, modulesFor, personaOf } from './index.js';
import { ORDERS, SHELVED_HOME } from './persona.js';
import { REGISTRY } from './registry.js';
import { teamWeek } from './team-week.js';
import { together } from './together.js';
import { MODULE_IDS, type HomeData, type HomeInput, type HomePerson } from './types.js';

const NOW = new Date('2026-12-02T15:00:00Z'); // 10am church time

const team = (t: TeamId, derived: boolean, level: TeamLevel = 'member'): Membership => ({
	team: t,
	level,
	derived
});

// An AV member's roles carry av:member (slice 5 of docs/TEAM-AUDIENCES-PLAN.md), as accessFor gives them.
const person = (
	teams: Membership[],
	roles: AnyRole[] = [
		'volunteer',
		...(teams.some((t) => t.team === 'av') ? ['av:member' as const] : [])
	]
): HomePerson => ({
	rota: 'Sam Placeholder',
	roles,
	teams
});

const data = (over: Partial<HomeData> = {}): HomeData => ({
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

const SUNDAY: HomeData['next'] = {
	date: '2026-12-06',
	roles: ['Sound'],
	time: '9:30 am',
	shadow: false
};

const ids = (i: HomeInput) => modulesFor(i).map((m) => m.id);
const view = (i: HomeInput, id: string) => modulesFor(i).find((m) => m.id === id)?.view;
const run = (p: HomePerson, d: HomeData): HomeInput => ({ person: p, now: NOW, data: d });
// "Your team this week" and "This month together" are shelved (SHELVED_HOME): modulesFor never
// returns them, so their content is checked through the module's own builder.
const weekOf = (i: HomeInput) => teamWeek.build(i, personaOf(i.person));
const togetherOf = (i: HomeInput) => together.build(i, personaOf(i.person));

const fullDay = (): Partial<HomeData> => ({
	next: SUNDAY,
	news: [
		{ kind: 'news', sem: 'news', text: 'A note', href: '/my/news#a', at: '2026-12-01T00:00:00Z' }
	],
	recap: { date: '2026-11-29', served: 8, own: true },
	welcomed: [{ name: 'Pat', at: '2026-12-01T00:00:00Z' }],
	shoots: [
		{
			id: 's1',
			title: 'Choir shoot',
			date: '2026-12-10',
			spots: 2,
			createdAt: '2026-12-01T00:00:00Z'
		}
	],
	posts: [{ id: 'p1', title: 'Advent', postedAt: '2026-12-01T00:00:00Z', picture: null }],
	photos: [{ id: 'm1', src: '/media/m1/1200.jpg', alt: 'A placeholder picture' }],
	together: { sundays: 4, posts: 3, lessons: 9, shoots: 1 },
	helpCards: 4,
	setUp: 'card',
	resume: null,
	nexts: []
});

describe('personas', () => {
	it('tells the plan personas apart', () => {
		expect(personaOf(person([team('av', true)]))).toBe('av');
		expect(personaOf(person([team('creative', true)]))).toBe('creative');
		expect(personaOf(person([team('creative', false)]))).toBe('social');
		expect(personaOf(person([team('av', true), team('creative', true)]))).toBe('avCreative');
		expect(personaOf(person([team('youth', false)]))).toBe('youth');
		expect(personaOf(person([], ['coordinator']))).toBe('coordinator');
		expect(personaOf(person([]))).toBe('other');
	});

	it('has an order for every persona, naming only known modules, greeting first', () => {
		for (const order of Object.values(ORDERS)) {
			expect(order[0]).toBe('greeting');
			for (const id of order) expect(MODULE_IDS).toContain(id);
		}
		// Every registered module is a known id, once.
		expect(new Set(REGISTRY.map((m) => m.id)).size).toBe(REGISTRY.length);
	});

	it('never orders a shelved card, and closes every home with faith then help, above set up', () => {
		for (const order of Object.values(ORDERS)) {
			for (const id of SHELVED_HOME) expect(order).not.toContain(id);
			const f = order.indexOf('faith');
			expect(f).toBeGreaterThan(-1);
			const others = order.filter((id) => id !== 'faith' && id !== 'help' && id !== 'set-up');
			for (const id of others) expect(order.indexOf(id)).toBeLessThan(f);
			if (order.includes('help')) expect(order.indexOf('help')).toBe(f + 1);
			if (order.includes('set-up')) expect(order.at(-1)).toBe('set-up');
		}
	});
});

describe('modulesFor, per persona (the plan table)', () => {
	it('AV-only: greeting, next Sunday, new since, places, help, set up (team week and together are shelved)', () => {
		const p = person([team('av', true)]);
		expect(ids(run(p, data(fullDay())))).toEqual([
			'greeting',
			'next',
			'new-since',
			'places',
			'help',
			'set-up'
		]);
		const week = weekOf(run(p, data(fullDay())));
		// AV sees the recap and the joiner (built directly: the New since de-duplication only runs in modulesFor), no shoots or posts.
		expect(week?.kind === 'team-week' && week.blocks.map((b) => b.type)).toEqual([
			'recap',
			'welcomed'
		]);
		const tog = togetherOf(run(p, data(fullDay())));
		expect(tog?.kind === 'together' && tog.tiles.map((t) => t.label)).toEqual([
			'Sundays',
			'Lessons'
		]);
	});

	it('Creative photo: no help card; shoots and cleared pictures lead the (shelved) team week', () => {
		const p = person([team('creative', true)]);
		const got = ids(run(p, data(fullDay())));
		expect(got).toEqual(['greeting', 'next', 'new-since', 'places', 'set-up']);
		const week = weekOf(run(p, data(fullDay())));
		expect(week?.kind === 'team-week' && week.blocks.map((b) => b.type)).toEqual([
			'shoots',
			'photos',
			'posts',
			'recap',
			'welcomed'
		]);
	});

	it('social poster: no Sundays card, never "No Sundays for you just yet"', () => {
		const p = person([team('creative', false)]);
		const d = data({ ...fullDay(), next: null, deskPosts: 3 });
		const got = ids(run(p, d));
		expect(got).not.toContain('next');
		expect(got).not.toContain('help');
		expect(got.slice(0, 3)).toEqual(['greeting', 'new-since', 'places']);
		const g = view(run(p, d), 'greeting');
		expect(g?.kind === 'greeting' && g.line).toBe('3 posts on the desk this week.');
		// The week leads with what went out.
		const week = weekOf(run(p, d));
		expect(week?.kind === 'team-week' && week.blocks[0].type).toBe('posts');
	});

	it('AV plus Creative: AV blocks then Creative blocks, both jobs welcome', () => {
		const p = person([team('av', true), team('creative', true)]);
		expect(ids(run(p, data(fullDay())))).toEqual([
			'greeting',
			'next',
			'new-since',
			'places',
			'help',
			'set-up'
		]);
		const week = weekOf(run(p, data(fullDay())));
		expect(week?.kind === 'team-week' && week.blocks.map((b) => b.type)).toEqual([
			'recap',
			'welcomed',
			'shoots',
			'photos',
			'posts'
		]);
	});

	it('teen youth creator: greeting, and new items from news only; no AV, no adults', () => {
		const p = person([team('youth', false)], ['youth:member']);
		const d = data({
			...fullDay(),
			next: null,
			posts: [{ id: 'p1', title: 'Adult post', postedAt: '2026-12-01T00:00:00Z', picture: null }]
		});
		expect(ids(run(p, d))).toEqual(['greeting', 'new-since', 'places']);
		const v = view(run(p, d), 'new-since');
		expect(v?.kind === 'new-since' && v.items.map((i) => i.kind)).toEqual(['news']);
	});

	it('leader: greeting, next Sunday only when on the rota, then the team', () => {
		const p = person([], ['coordinator']);
		const off = ids(run(p, data({ ...fullDay(), next: null })));
		expect(off).not.toContain('next');
		expect(off).toContain('help');
		expect(off.slice(0, 3)).toEqual(['greeting', 'new-since', 'places']);
		expect(ids(run(p, data(fullDay())))).toContain('next');
		const tog = togetherOf(run(p, data(fullDay())));
		expect(tog?.kind === 'together' && tog.tiles.length).toBe(4);
	});
});

describe('during a live run', () => {
	it('shows only the greeting, the next Sunday and the help card', () => {
		for (const p of [
			person([team('av', true)]),
			person([team('creative', true)]),
			person([team('av', true), team('creative', true)]),
			person([], ['coordinator'])
		]) {
			const got = ids(run(p, data({ ...fullDay(), live: true })));
			for (const id of got) expect(['greeting', 'next', 'help']).toContain(id);
			expect(got).not.toContain('new-since');
			expect(got).not.toContain('team-week');
			expect(got).not.toContain('together');
			expect(got).not.toContain('set-up');
		}
		const av = person([team('av', true)]);
		expect(ids(run(av, data({ ...fullDay(), live: true })))).toEqual(['greeting', 'next', 'help']);
	});

	it('says a service is on, calmly', () => {
		const g = view(run(person([team('av', true)]), data({ live: true })), 'greeting');
		expect(g?.kind === 'greeting' && g.line).toBe('A service is on now.');
	});
});

describe('what each module says', () => {
	it('greets by first name only, with the church clock', () => {
		const g = view(run(person([team('av', true)]), data({ next: SUNDAY })), 'greeting');
		expect(g).toMatchObject({ kind: 'greeting', hello: 'Good morning', name: 'Sam' });
		expect(helloFor(new Date('2026-12-02T23:00:00Z'))).toBe('Good evening'); // 6pm
		expect(helloFor(new Date('2026-12-02T20:00:00Z'))).toBe('Good afternoon'); // 3pm
	});

	it('names the job, the day and the time when there is one this week', () => {
		const line = greetingLine(run(person([team('av', true)]), data({ next: SUNDAY })), 'av');
		expect(line).toBe("You're on Sound on Sun, Dec 6, 9:30\u00a0am.");
	});

	it('the hello stands alone when the ticket under it says the same Sunday', () => {
		const g = view(run(person([team('av', true)]), data({ next: SUNDAY })), 'greeting');
		expect(g?.kind === 'greeting' && g.line).toBe('');
		const n = view(run(person([team('av', true)]), data({ next: SUNDAY })), 'next');
		expect(n?.kind === 'next' && !n.empty && !n.fold).toBe(true);
	});

	it('says "Next:" with the full date when the job is more than a week off', () => {
		const far = { ...SUNDAY!, date: '2026-12-24', roles: ['Stream'] };
		const p = person([team('av', true)]);
		expect(greetingLine(run(p, data({ next: far })), 'av')).toBe(
			'Next: Stream, Thursday, December 24, 9:30\u00a0am.'
		);
		const watch = { ...far, roles: ['Sound'], shadow: true, time: null };
		expect(greetingLine(run(p, data({ next: watch })), 'av')).toBe(
			'Next: watching Sound, Thursday, December 24.'
		);
	});

	it('never says nothing is on when a job is ahead, however far', () => {
		const far = { ...SUNDAY!, date: '2027-03-07' };
		const g = view(run(person([team('av', true)]), data({ next: far })), 'greeting');
		expect(g?.kind === 'greeting' && g.line).not.toMatch(/nothing/i);
	});

	it('in the Creative workspace, speaks for Creative and names the next AV Sunday', () => {
		const p = {
			...person([team('av', true), team('creative', true)]),
			workspace: 'creative' as const
		};
		expect(greetingLine(run(p, data({ otherNext: { date: '2026-12-13' } })), 'av')).toBe(
			'No Photo or Video Sunday yet. Your next AV Sunday is Sun, Dec 13.'
		);
		expect(greetingLine(run(p, data()), 'av')).toBe('No Photo or Video Sunday yet.');
	});

	it('has a calm line for a quiet week', () => {
		const g = view(run(person([team('av', true)]), data()), 'greeting');
		expect(g?.kind === 'greeting' && g.line).toBe('Nothing on the rota for you right now.');
	});

	it('shows an AV person with nothing coming a calm next Sunday card, not hiding it', () => {
		expect(view(run(person([team('av', true)]), data()), 'next')).toEqual({
			kind: 'next',
			empty: true
		});
	});

	it('hides next Sunday for a new person with nothing yet (the welcome leads)', () => {
		const p = person([team('av', true)]);
		expect(ids(run(p, data({ welcome: true })))).not.toContain('next');
	});

	it('caps New since at five lines and never says zero', () => {
		const item = (n: number) => ({
			kind: 'news' as const,
			sem: 'news',
			text: `n${n}`,
			href: `/my/news#${n}`,
			at: '2026-12-01T00:00:00Z'
		});
		const d = data({
			...fullDay(),
			news: [item(1), item(2), item(3)],
			guides: [
				{ kind: 'guide', sem: 'guides', text: 'Guide: X', href: '/wiki/x', at: '2026-12-01' }
			],
			courses: [
				{
					kind: 'course',
					sem: 'courses',
					text: 'Course: Y',
					href: '/my/learn/c/y',
					at: '2026-12-01'
				}
			],
			recapNew: {
				kind: 'recap',
				sem: 'recap',
				text: 'Your Sunday',
				href: '/my/recap/d',
				at: '2026-12-01'
			}
		});
		const v = view(run(person([team('av', true)]), d), 'new-since');
		expect(v?.kind === 'new-since' && v.items.length).toBe(5);
	});

	it('says "All caught up" once, then nothing', () => {
		const p = person([team('av', true)]);
		const first = view(run(p, data({ quietBefore: false })), 'new-since');
		expect(first).toEqual({ kind: 'new-since', items: [], caughtUp: true });
		expect(ids(run(p, data({ quietBefore: true })))).not.toContain('new-since');
		// Something new brings it back whatever the last visit was.
		const again = ids(run(p, data({ quietBefore: true, ...fullDay() })));
		expect(again).toContain('new-since');
	});

	it('words people who joined by first name and never alone as data', () => {
		const d = data({
			welcomed: [
				{ name: 'Pat', at: '2026-12-01T00:00:00Z' },
				{ name: 'Jordan', at: '2026-12-01T00:00:00Z' }
			]
		});
		const v = view(run(person([team('av', true)]), d), 'new-since');
		expect(v?.kind === 'new-since' && v.items[0].text).toBe('Pat and Jordan joined the team');
	});

	it('does not repeat in Your team this week a joiner New since already lists', () => {
		const p = person([team('av', true)]);
		const d = data({ welcomed: [{ name: 'Pat', at: '2026-12-01T00:00:00Z' }] });
		const got = modulesFor(run(p, d));
		const since = got.find((m) => m.id === 'new-since')?.view;
		expect(since?.kind === 'new-since' && since.items.map((x) => x.kind)).toContain('people');
		// team-week is shelved (SHELVED_HOME): the repeat-dropping interplay is no longer reachable.
		expect(got.map((m) => m.id)).not.toContain('team-week');
	});

	it('leaves out a zero count, and draws the band only with two or more counts', () => {
		const p = person([team('av', true)]);
		const one = run(p, data({ together: { sundays: 5, posts: 0, lessons: 0, shoots: 0 } }));
		expect(togetherOf(one)).toBeNull();
		const two = togetherOf(
			run(p, data({ together: { sundays: 1, posts: 0, lessons: 1, shoots: 0 } }))
		);
		expect(two?.kind === 'together' && two.tiles.map((t) => `${t.value} ${t.word}`)).toEqual([
			'1 Sunday covered',
			'1 lesson finished'
		]);
		expect(togetherOf(run(p, data()))).toBeNull();
	});

	it('words each count as a whole phrase', () => {
		const p = person([team('creative', true)]);
		const v = togetherOf(
			run(p, data({ together: { sundays: 0, posts: 1, lessons: 9, shoots: 2 } }))
		);
		expect(v?.kind === 'together' && v.tiles.map((t) => `${t.value} ${t.word}`)).toEqual([
			'1 post went out',
			'2 shoots done',
			'9 lessons finished'
		]);
	});

	it('draws no module with nothing to say', () => {
		const p = person([team('av', true)]);
		const got = ids(run(p, data({ quietBefore: true })));
		// An empty next card, the places row (it always has something to say) and the help row stay; no team week, no together, no set up.
		expect(got).toEqual(['greeting', 'next', 'places', 'help']);
	});

	it('shows the help row only to AV people and leaders, and counts cards in words', () => {
		expect(ids(run(person([team('creative', true)]), data(fullDay())))).not.toContain('help');
		expect(view(run(person([team('av', true)]), data({ helpCards: 4 })), 'help')).toEqual({
			kind: 'help',
			cards: 4
		});
	});

	it('shows Get set up, or the phone hint, but not over the welcome', () => {
		const p = person([team('av', true)]);
		expect(view(run(p, data({ setUp: 'install' })), 'set-up')).toEqual({
			kind: 'set-up',
			card: 'install'
		});
		expect(ids(run(p, data({ setUp: 'card', welcome: true })))).not.toContain('set-up');
	});

	it('never carries a maker, a contact or an away date in any view', () => {
		const p = person([team('av', true), team('creative', true)]);
		const json = JSON.stringify(modulesFor(run(p, data(fullDay()))));
		expect(json).not.toMatch(/maker|email|phone|away|@/i);
	});
});

describe('the resume card ranks up', () => {
	const item = {
		kind: 'lesson' as const,
		title: 'Mic check',
		where: 'Sound basics',
		href: '/my/learn/c/sound-basics/mic-check',
		progress: null
	};

	it('sits right under the ticket for every persona when something is unfinished', () => {
		const people: HomePerson[] = [
			person([team('av', true)]),
			person([team('creative', true)]),
			person([team('av', true), team('creative', true)]),
			person([team('av', true)], ['volunteer', 'coordinator']),
			person([team('creative', false)])
		];
		for (const p of people) {
			const got = ids(run(p, data({ ...fullDay(), resume: item })));
			const at = got.indexOf('resume');
			expect(at).toBeGreaterThan(0);
			const after = got.includes('next') ? got.indexOf('next') : got.indexOf('greeting');
			expect(at).toBe(after + 1);
		}
	});

	it('keeps the persona order when there are only offers', () => {
		const p = person([team('av', true)], ['volunteer', 'coordinator']);
		const got = ids(
			run(p, data({ ...fullDay(), nexts: [{ kind: 'path', text: 'Step', href: '/p' }] }))
		);
		expect(got.indexOf('resume')).toBeGreaterThan(got.indexOf('new-since'));
	});
});
