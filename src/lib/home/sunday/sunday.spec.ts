// Sunday mode (docs/TEAMS-PLAN.md "Sunday mode"): which blocks each kind of person gets in each
// phase, which home modules fold away on duty and during a service, and the preview helpers
// ("show this home as of", read only). Pure: a fixed clock and placeholder names.
import { describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import type { Membership, TeamId } from '#lib/teams.js';
import { cellsFor } from '../layout.js';
import { modulesFor } from '../index.js';
import {
	atValue,
	isPreviewWrite,
	isPreviewing,
	parseAt,
	previewBack,
	previewFor,
	previewWords
} from '../preview.js';
import type { HomeData, HomeInput, HomePerson } from '../types.js';
import { sundayBlocks, sundayWho } from './blocks.js';
import type { SundayData, SundayJob } from './types.js';

const NOW = new Date('2026-12-06T15:00:00Z'); // 10am church time, a Sunday

const team = (t: TeamId, derived: boolean): Membership => ({ team: t, level: 'member', derived });
const person = (teams: Membership[], roles: AnyRole[] = ['volunteer']): HomePerson => ({
	rota: 'Sam Placeholder',
	roles,
	teams
});

const home = (over: Partial<HomeData> = {}): HomeData => ({
	today: '2026-12-06',
	live: false,
	next: { date: '2026-12-06', roles: ['Sound'], time: '9:30 am', shadow: false },
	welcome: false,
	deskPosts: 0,
	since: '2026-11-29T00:00:00.000Z',
	quietBefore: false,
	news: [
		{ kind: 'news', sem: 'news', text: 'A note', href: '/my/news#a', at: '2026-12-01T00:00:00Z' }
	],
	recapNew: null,
	guides: [],
	courses: [],
	welcomed: [],
	shoots: [],
	posts: [],
	photos: [],
	recap: { date: '2026-11-29', served: 6, own: false },
	together: { sundays: 4, posts: 3, lessons: 9, shoots: 1 },
	helpCards: 3,
	setUp: 'card',
	resume: null,
	nexts: [],
	...over
});

const job = (tone: SundayJob['tone'], role: string): SundayJob => ({
	role,
	tone,
	service: 'Contemporary',
	time: '9:30',
	arrive: '8:45',
	room: 'Sanctuary'
});

const sunday = (over: Partial<SundayData> = {}): SundayData => ({
	date: '2026-12-06',
	jobs: [],
	services: [
		{
			name: 'Contemporary',
			time: '9:30',
			room: 'Sanctuary',
			people: [
				{ name: 'Pat', role: 'Sound', tone: 'sound', you: true },
				{ name: 'Jordan', role: 'Camera', tone: 'cam' }
			],
			open: 1,
			confirmed: 1
		}
	],
	confirmed: false,
	checklist: null,
	orderIn: true,
	stream: { state: 'next', label: 'Starts in 20 min' },
	run: null,
	arrivals: null,
	shoot: null,
	shots: [],
	desk: [],
	clips: 0,
	thanks: 0,
	recap: null,
	served: false,
	...over
});

const AV = person([team('av', true)]);
const PHOTO = person([team('creative', true)]);
const SOCIAL = person([team('creative', false)]);
const COORD = person([], ['coordinator']);
const YOUTH = person([team('youth', false)]);

const input = (
	p: HomePerson,
	phase: HomeInput['phase'],
	s: SundayData,
	d: Partial<HomeData> = {}
): HomeInput => ({ person: p, now: NOW, data: home(d), phase, sunday: s });

const types = (i: HomeInput, id: string) => {
	const v = modulesFor(i).find((m) => m.id === id)?.view;
	return v && v.kind === 'sunday' ? v.blocks.map((b) => b.type) : null;
};
const ids = (i: HomeInput) => modulesFor(i).map((m) => m.id);

describe('who is looking', () => {
	it('picks the persona on the day', () => {
		expect(sundayWho(sunday({ jobs: [job('sound', 'Sound')] }), 'av')).toBe('duty');
		expect(sundayWho(sunday(), 'av')).toBe('team');
		expect(sundayWho(sunday(), 'creative')).toBe('team');
		expect(sundayWho(sunday(), 'social')).toBe('social');
		expect(sundayWho(sunday(), 'coordinator')).toBe('coordinator');
		// A coordinator with a job of their own is still a coordinator first.
		expect(sundayWho(sunday({ jobs: [job('sound', 'Sound')] }), 'coordinator')).toBe('coordinator');
		expect(sundayWho(sunday(), 'youth')).toBe('stream-only');
		expect(sundayWho(sunday(), 'other')).toBe('stream-only');
	});
});

describe('blocks per persona per phase', () => {
	const duty = sunday({ jobs: [job('sound', 'Sound')], checklist: { steps: 5, done: 2 } });
	const creativeDuty = sunday({ jobs: [job('photo', 'Photo')], shots: ['A wide shot'] });

	it('eve: only someone with a job tomorrow gets the calm card', () => {
		expect(types(input(AV, 'eve', duty), 'sunday-eve')).toEqual(['tomorrow']);
		expect(types(input(AV, 'eve', sunday()), 'sunday-eve')).toBeNull();
		expect(types(input(COORD, 'eve', sunday()), 'sunday-eve')).toBeNull();
		expect(types(input(COORD, 'eve', duty), 'sunday-eve')).toEqual(['tomorrow']);
	});
	it('arrive, on duty: the station leads, who you serve with under it; Creative adds the shoot', () => {
		expect(types(input(AV, 'arrive', duty), 'sunday-arrive')).toEqual(['station', 'with']);
		const creative = types(input(PHOTO, 'arrive', creativeDuty), 'sunday-arrive') ?? [];
		expect(creative[0]).toBe('station');
		expect(['with', 'who']).toContain(creative[1]);
		expect(creative[2]).toBe('shoot');
	});
	it('the station keeps its actions (checklist, order) in every phase, never compact', () => {
		for (const phase of ['arrive', 'during'] as const) {
			for (const who of [AV, COORD]) {
				const v = modulesFor(input(who, phase, duty)).find((m) => m.view.kind === 'sunday')?.view;
				const station =
					v && v.kind === 'sunday' ? v.blocks.find((b) => b.type === 'station') : undefined;
				expect(station && station.type === 'station' && station.compact).toBe(false);
				expect(station && station.type === 'station' && station.orderIn).not.toBeNull();
			}
		}
	});
	it('serving with you: the others on your own services, never yourself', () => {
		const v = modulesFor(input(AV, 'arrive', duty)).find((m) => m.view.kind === 'sunday')?.view;
		const block = v && v.kind === 'sunday' ? v.blocks.find((b) => b.type === 'with') : undefined;
		expect(block?.type).toBe('with');
		if (block?.type !== 'with') return;
		expect(block.people.length).toBeGreaterThan(0);
		const mine = duty.jobs.map((j) => j.role + '|' + j.service);
		for (const p of block.people) {
			expect(mine).not.toContain(p.role + '|' + p.service);
			expect(duty.jobs.some((j) => j.service === p.service || j.service === 'Both services')).toBe(
				true
			);
		}
	});
	it('arrive, off duty: who and the stream, with the order; no station, no checklist', () => {
		expect(types(input(AV, 'arrive', sunday()), 'sunday-arrive')).toEqual([
			'who',
			'stream',
			'order'
		]);
		expect(types(input(PHOTO, 'arrive', sunday()), 'sunday-arrive')).toEqual([
			'who',
			'stream',
			'order'
		]);
	});
	it('arrive, social: the desk first, then who and the stream', () => {
		expect(types(input(SOCIAL, 'arrive', sunday()), 'sunday-arrive')).toEqual([
			'desk',
			'who',
			'stream'
		]);
	});
	it('arrive, leader: the team block; with a job their own station leads, then the team', () => {
		expect(types(input(COORD, 'arrive', sunday()), 'sunday-arrive')).toEqual(['coordinator']);
		expect(types(input(COORD, 'arrive', duty), 'sunday-arrive')).toEqual([
			'station',
			'with',
			'coordinator'
		]);
	});
	it('during, on duty: station, who you serve with, help (follow only with a run); off duty: the stream and who', () => {
		expect(types(input(AV, 'during', duty), 'sunday-during')).toEqual(['station', 'with', 'help']);
		expect(
			types(input(AV, 'during', { ...duty, run: { service: 'Contemporary' } }), 'sunday-during')
		).toEqual(['station', 'with', 'follow', 'help']);
		expect(types(input(AV, 'during', sunday()), 'sunday-during')).toEqual(['stream', 'who']);
		expect(types(input(SOCIAL, 'during', sunday()), 'sunday-during')).toEqual(['stream', 'who']);
		expect(
			types(input(COORD, 'during', sunday({ run: { service: 'Contemporary' } })), 'sunday-during')
		).toEqual(['coordinator']);
	});
	it('after: thanks and recap only when there is something, always with a way back', () => {
		const served = sunday({ served: true });
		expect(types(input(AV, 'after', served), 'sunday-after')).toEqual(['after']);
		expect(types(input(AV, 'after', sunday({ thanks: 2 })), 'sunday-after')).toEqual(['after']);
		expect(types(input(AV, 'after', sunday({ recap: '2026-12-06' })), 'sunday-after')).toEqual([
			'after'
		]);
		expect(types(input(AV, 'after', sunday()), 'sunday-after')).toBeNull();
		expect(types(input(YOUTH, 'after', served), 'sunday-after')).toBeNull();
	});
	it('youth and anyone with no team get the stream link and nothing else', () => {
		expect(types(input(YOUTH, 'arrive', sunday()), 'sunday-arrive')).toEqual(['stream']);
		expect(types(input(person([]), 'during', sunday()), 'sunday-during')).toEqual(['stream']);
	});
	it('only the module of the current phase draws; none on an ordinary day', () => {
		const i = input(AV, 'arrive', duty);
		expect(ids(i).filter((id) => id.startsWith('sunday-'))).toEqual(['sunday-arrive']);
		expect(ids({ ...i, phase: 'none' }).some((id) => id.startsWith('sunday-'))).toBe(false);
		expect(
			ids({ ...i, phase: undefined, sunday: undefined }).some((id) => id.startsWith('sunday-'))
		).toBe(false);
	});
	it('sundayBlocks never gives a leader count more than the day holds', () => {
		const [b] = sundayBlocks(
			'coordinator',
			'arrive',
			sunday({ arrivals: { here: 1, expected: 2 } })
		);
		expect(b).toMatchObject({
			type: 'coordinator',
			gaps: 1,
			confirmed: { yes: 1, of: 2 },
			arrivals: { here: 1, expected: 2 }
		});
	});
});

describe('what folds away', () => {
	const duty = sunday({ jobs: [job('sound', 'Sound')] });
	const FOLDED = ['resume', 'note', 'new-since', 'invite'];

	it('an ordinary day keeps the resume card, note, new since and invitations', () => {
		const i = input(AV, 'none', duty);
		expect(ids(i)).toContain('new-since');
	});
	it('on duty (arrive) modules 3, 4, 5 and 8 are gone, by registry key', () => {
		const got = ids(input(AV, 'arrive', duty));
		for (const id of FOLDED) expect(got).not.toContain(id);
		expect(got).toContain('sunday-arrive');
	});
	it('a real resume item shows on an ordinary day and never in a live phase', () => {
		const item = {
			kind: 'lesson' as const,
			title: 'Mic check',
			where: 'Sound basics',
			href: '/my/learn',
			progress: { done: 1, total: 4 }
		};
		expect(ids(input(AV, 'none', duty, { resume: item }))).toContain('resume');
		for (const s of [duty, sunday()])
			expect(ids(input(AV, 'during', s, { resume: item }))).not.toContain('resume');
		expect(ids(input(COORD, 'during', sunday(), { resume: item }))).not.toContain('resume');
		expect(ids(input(AV, 'arrive', duty, { resume: item }))).not.toContain('resume');
	});
	it('off duty and arriving keeps them', () => {
		expect(ids(input(AV, 'arrive', sunday()))).toContain('new-since');
	});
	it('in every during phase they are gone, on or off duty', () => {
		for (const s of [duty, sunday()]) {
			const got = ids(input(AV, 'during', s));
			for (const id of FOLDED) expect(got).not.toContain(id);
		}
		expect(ids(input(COORD, 'during', sunday()))).not.toContain('new-since');
	});
	it('on duty while the service is on, only the greeting, places and Sunday mode remain', () => {
		expect(ids(input(AV, 'during', duty))).toEqual(['greeting', 'sunday-during', 'places']);
	});
	it('a live run keeps the live rule (greeting, next, help) plus Sunday mode', () => {
		const i = input(AV, 'during', sunday(), { live: true });
		expect(ids(i).every((id) => ['greeting', 'next', 'help', 'sunday-during'].includes(id))).toBe(
			true
		);
	});
	it('on duty and arriving, the ticket steps aside but cover asks stay', () => {
		const next = modulesFor(input(AV, 'arrive', duty)).find((m) => m.id === 'next');
		expect(next?.view).toMatchObject({ kind: 'next', fold: 'ticket' });
		const cells = cellsFor(modulesFor(input(AV, 'arrive', duty)), {
			hasLater: true,
			hasNeeds: true
		});
		expect(cells.map((c) => c.key)).toContain('sunday');
		expect(cells.map((c) => c.key)).not.toContain('ticket');
		expect(cells.map((c) => c.key)).toContain('needs');
		const none = cellsFor(modulesFor(input(AV, 'arrive', duty)), {
			hasLater: true,
			hasNeeds: false
		});
		expect(none.map((c) => c.key)).not.toContain('needs');
	});
	it('wording stays calm: nothing red, no streaks or countdown on the day', () => {
		const text = JSON.stringify(modulesFor(input(AV, 'arrive', sunday())));
		expect(text).not.toMatch(/missed|late|overdue|streak|you haven't/i);
	});
});

describe('show this home as of (read only)', () => {
	it('reads a church-time moment and nothing else', () => {
		// Dec 6, 9:30 am EST is 14:30Z.
		expect(parseAt('2026-12-06T09:30')?.toISOString()).toBe('2026-12-06T14:30:00.000Z');
		expect(parseAt('2026-12-06')).toBeNull();
		expect(parseAt('nonsense')).toBeNull();
		expect(parseAt('2026-13-45T25:99')).toBeNull();
		expect(parseAt(null)).toBeNull();
		expect(atValue('2026-12-06T09:30:00')).toBe('2026-12-06T09:30');
		expect(previewWords('2026-12-06T09:30')).toBe('Sunday 6 December, 9:30 am');
		expect(previewWords('2026-12-06T13:05')).toBe('Sunday 6 December, 1:05 pm');
	});
	it('is for leaders only: ignored for a volunteer, the worship team and church staff', () => {
		const at = '2026-12-06T09:30';
		expect(previewFor(['coordinator'], at)).not.toBeNull();
		expect(previewFor(['admin'], at)).not.toBeNull();
		expect(previewFor(['volunteer'], at)).toBeNull();
		expect(previewFor(['viewer'], at)).toBeNull();
		expect(previewFor(['guest'], at)).toBeNull();
		expect(previewFor(['worship:member'], at)).toBeNull();
		expect(previewFor(['coordinator'], null)).toBeNull();
	});
	it('refuses every write sent from a previewed home, and only those', () => {
		const origin = 'https://hub.example';
		const pv = `${origin}/my?at=2026-12-06T09:30`;
		for (const m of ['POST', 'PUT', 'PATCH', 'DELETE'])
			expect(isPreviewWrite(m, pv, origin)).toBe(true);
		expect(isPreviewWrite('GET', pv, origin)).toBe(false);
		// The real home, other pages, other sites, a bad time and no referer are all left alone.
		expect(isPreviewWrite('POST', `${origin}/my`, origin)).toBe(false);
		expect(isPreviewWrite('POST', `${origin}/my/news?at=2026-12-06T09:30`, origin)).toBe(false);
		expect(isPreviewWrite('POST', `https://evil.example/my?at=2026-12-06T09:30`, origin)).toBe(
			false
		);
		expect(isPreviewWrite('POST', `${origin}/my?at=soon`, origin)).toBe(false);
		expect(isPreviewWrite('POST', null, origin)).toBe(false);
		expect(isPreviewWrite('POST', 'not a url', origin)).toBe(false);
	});
	it('a forged at from a volunteer is ignored, in the page and in the overlays', () => {
		const url = new URL('https://hub.example/my?at=2026-12-06T09:30');
		expect(previewFor(['volunteer'], url.searchParams.get('at'))).toBeNull();
		expect(isPreviewing(url, ['volunteer'])).toBe(false);
		expect(isPreviewing(url, ['coordinator'])).toBe(true);
		// Only the home is a preview: the same query on another page is not.
		expect(
			isPreviewing(new URL('https://hub.example/my/news?at=2026-12-06T09:30'), ['coordinator'])
		).toBe(false);
	});
	it('a write with no Referer is not a preview write (a preview page has nothing to submit)', () => {
		expect(isPreviewWrite('POST', null, 'https://hub.example')).toBe(false);
		expect(isPreviewWrite('POST', '', 'https://hub.example')).toBe(false);
	});
	it('a refused plain form goes back to the previewed home with a notice, never JSON', () => {
		const origin = 'https://hub.example';
		expect(previewBack(`${origin}/my?at=2026-12-06T09:30`, origin)).toBe(
			'/my?at=2026-12-06T09%3A30&refused=1'
		);
		expect(previewBack(null, origin)).toBeNull();
		expect(previewBack('https://evil.example/my?at=2026-12-06T09:30', origin)).toBeNull();
	});
});
