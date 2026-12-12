// Creative home and Sunday brief (docs/CREATIVE-SPLIT-PLAN.md step 3), for a Creative-only person:
// the home's modules, the brief and its door, the shared directory's filters, the paths default and
// the For you order. Over the real migrations; placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { modulesFor, type HomeInput } from '#lib/home/index.js';
import { creativeOnly, creativeRows, type CreativeFacts } from '#lib/home/creative.js';
import { firstJob } from '#lib/training-paths.js';
import { sortForBell, type NoticeItem } from '#lib/notices.js';
import { filterPeople, sortPeople, type DirectoryPerson } from '#lib/profiles.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { sundayBrief } = await import('./sunday-brief');
const thisSunday = await import('../../routes/(team)/my/this-sunday/+page.server.js');
const help = await import('../../routes/(team)/my/help/+page.server.js');

const roles: AnyRole[] = rolesOf('volunteer', [], ['creative:member']);
const locals = {
	user: { id: 'u1', email: 'sam@example.org', name: 'Sam' },
	rota: 'Sam',
	role: 'volunteer',
	roles
} as unknown as App.Locals;

const facts: CreativeFacts = {
	shoots: 0,
	posts: 0,
	reviews: 0,
	kit: [],
	given: 0,
	asks: 0,
	cards: [],
	date: '',
	may: { shoots: true, social: true }
};

function input(next: HomeInput['data']['next']): HomeInput {
	return {
		person: {
			rota: 'Sam',
			roles,
			teams: [{ team: 'creative', level: 'member', derived: !!next } as never],
			workspace: 'creative'
		},
		now: new Date('2030-01-02T12:00:00Z'),
		data: {
			today: '2030-01-02',
			live: false,
			next,
			welcome: false,
			creative: { ...facts, shoots: 2 },
			news: [],
			guides: [],
			courses: [],
			welcomed: [],
			shoots: [],
			posts: [],
			photos: [],
			nexts: [],
			resume: null,
			recap: null,
			recapNew: null,
			together: { sundays: 0, posts: 0, lessons: 0, shoots: 0 },
			helpCards: 0,
			setUp: null,
			deskPosts: 0,
			since: '2030-01-01T00:00:00Z',
			quietBefore: true
		}
	};
}

beforeEach(async () => {
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, fixture as unknown as Snapshot);
});

describe('Creative home', () => {
	it('leads with the Sunday, then the rows, and its help door is Creative help', () => {
		const ids = modulesFor(
			input({ date: '2030-01-06', roles: ['Photo'], time: null, shadow: false })
		).map((m) => m.id);
		expect(ids.indexOf('next')).toBeLessThan(ids.indexOf('creative'));
		expect(ids.indexOf('creative')).toBeLessThan(ids.indexOf('places'));
		const views = modulesFor(input(null)).map((m) => m.view);
		expect(views.find((v) => v.kind === 'help')).toMatchObject({ creative: true });
		expect(views.some((v) => v.kind === 'next' && !v.fold)).toBe(false);
	});
	it('with no Sundays leads with Social and Shoots; with them, empty rows go', () => {
		expect(creativeRows(facts, false).map((r) => r.key)).toEqual(['posts', 'shoots']);
		expect(creativeRows(facts, true)).toEqual([]);
	});
	it('keeps only Photo and Video Sundays', () => {
		const card = (id: string, slot: string) =>
			({ id, date: id, jobs: [{ slot }], away: false }) as never;
		const d = creativeOnly({
			next: card('2030-01-06', 'sound_t'),
			upcoming: [card('2030-01-13', 'photo')],
			ready: null,
			handedBack: []
		} as never);
		expect(d.next?.id).toBe('2030-01-13');
		expect(d.upcoming).toEqual([]);
	});
});

describe('Sunday brief', () => {
	it('This Sunday and the booth help send a Creative person to their own pages', async () => {
		for (const [page, path, to] of [
			[thisSunday, '/my/this-sunday', '/my/this-sunday/brief'],
			[help, '/my/help', '/my/help/creative']
		] as const) {
			const e = await (page.load as (e: unknown) => Promise<unknown>)({
				locals,
				url: new URL(`https://hub.example${path}`),
				depends: () => {}
			}).catch((x: unknown) => x);
			expect(isRedirect(e) && e.location).toBe(to);
		}
	});
	it('carries times and Photo and Video only', async () => {
		const b = await sundayBrief(env.DB, { rota: 'Sam', names: true }, '', '2000-01-01');
		expect(b.date).toBeTruthy();
		expect(b.crew.map((c) => c.job)).toEqual(['photo', 'video']);
		expect(Object.keys(b)).toEqual(['date', 'note', 'times', 'crew', 'shoots']);
	});
});

describe('paths, directory and For you', () => {
	const p = (job: string, level = '') => ({ job, level, done: 0, total: 3 });
	it('opens on a Creative job, not Sound', () => {
		const list = [p('sound'), p('photo'), p('video')];
		expect(firstJob(list, true)).toBe('photo');
		expect(firstJob([p('sound'), p('video', 'Trained')], true)).toBe('video');
		expect(firstJob(list, false)).toBe('sound');
	});
	it('filters the one directory by team', () => {
		const people = [
			{ rota: 'Sam', name: 'Sam', teams: ['creative'], leads: [], jobs: [] },
			{ rota: 'Pat', name: 'Pat', teams: ['av'], leads: [], jobs: [] }
		] as unknown as DirectoryPerson[];
		expect(filterPeople(people, 'team:creative', '').map((x) => x.rota)).toEqual(['Sam']);
		expect(sortPeople(people, 'name').map((x) => x.rota)).toEqual(['Pat', 'Sam']);
		expect(sortPeople(people, 'team').map((x) => x.rota)).toEqual(['Pat', 'Sam']);
	});
	it('orders a workspace first without dropping anything', () => {
		const item = (key: string, team?: 'av' | 'creative') =>
			({ key, kind: 'news', priority: 'heads', at: '', team }) as NoticeItem;
		const list = [item('a', 'av'), item('b'), item('c', 'creative')];
		expect(sortForBell(list, 'creative').map((i) => i.key)).toEqual(['c', 'b', 'a']);
		expect(sortForBell(list)).toHaveLength(3);
	});
});
