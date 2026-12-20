import { describe, expect, it } from 'vitest';
import {
	worshipBar,
	worshipItemsFor,
	namesAreMany,
	inDays,
	jobWords,
	jobsOf,
	longDate,
	minusMinutes,
	myCalendar,
	serviceTime,
	academyPlace,
	academyTabs,
	leadsTraining,
	hasAcademy,
	inWorship,
	teamWorkspace,
	guestWorkspace,
	NAV_GROUPS,
	NAV_GROUP_IDS,
	timeMinutes,
	timeWords,
	withAmPm,
	workspaceCurrent,
	worshipCurrent,
	worshipWorkspace
} from './team';
import {
	enqueue,
	loadQueue,
	refusedStatus,
	removeSent,
	saveQueue,
	tickedNow,
	type QueuedTick
} from './tick-queue';
import type { Setup, Slots } from './rota-types';

const setup: Setup = {
	services: [
		{ name: 'Traditional', short: 'Trad', before: '9:30', after: '11:00' },
		{ name: 'Contemporary', short: 'Contemp', before: '11:00', after: '9:00' }
	],
	swapDate: '2026-11-29',
	coordinators: 'Nathan, Josh and Leslie',
	specials: []
};

describe('times and dates', () => {
	it('picks the service time by the swap date', () => {
		expect(serviceTime(setup, 'Traditional', '2026-11-22')).toBe('9:30');
		expect(serviceTime(setup, 'Traditional', '2026-11-29')).toBe('11:00');
		expect(serviceTime(setup, 'Contemporary', '2026-12-06')).toBe('9:00');
		expect(serviceTime(setup, 'Traditional', '2026-12-24', true)).toBeNull();
		expect(serviceTime(null, 'Traditional', '2026-12-24')).toBeNull();
	});
	it('works out arrival times on a 12-hour clock', () => {
		expect(minusMinutes('11:00', 45)).toBe('10:15');
		expect(minusMinutes('9:00', 60)).toBe('8:00');
		expect(minusMinutes('12:30', 45)).toBe('11:45');
		expect(withAmPm('9:00')).toBe('9:00 am');
		expect(withAmPm('5:00')).toBe('5:00 pm');
		expect(withAmPm('8:30')).toBe('8:30 am');
		expect(withAmPm('12:15')).toBe('12:15 pm');
	});
	it('never writes 19:40 pm: a 24-hour time is converted first', () => {
		expect(timeWords('19:40')).toBe('7:40 pm');
		expect(timeWords('19:30')).toBe('7:30 pm');
		expect(timeWords('13:05')).toBe('1:05 pm');
		expect(timeWords('9:30')).toBe('9:30 am');
		expect(timeWords('09:30')).toBe('9:30 am');
		expect(timeWords('12:00')).toBe('12:00 pm');
		expect(timeWords('0:15')).toBe('12:15 am');
		expect(timeWords('not a time')).toBe('not a time');
		expect(minusMinutes('19:30', 45)).toBe('18:45');
		expect(withAmPm(minusMinutes('19:30', 45))).toBe('6:45 pm');
		expect(timeMinutes('7:30')).toBe(450);
		expect(timeMinutes('19:30')).toBe(1170);
	});
	it('says dates in words', () => {
		expect(longDate('2026-11-29')).toBe('Sunday, November 29');
		expect(inDays('2026-11-21', '2026-11-29')).toBe('In 8 days');
		expect(inDays('2026-11-21', '2026-11-22')).toBe('Tomorrow');
		expect(inDays('2026-11-21', '2026-11-21')).toBe('Today');
	});
	it('names the jobs someone holds', () => {
		const slots: Slots = {
			tradStream: '',
			tradSound: 'Sam',
			tradPro: '',
			tradCamera: '—',
			contSound: '',
			contPro: 'Sam'
		};
		expect(jobWords(jobsOf({ slots }, 'Sam'))).toBe(
			'Sound, Traditional and ProPresenter, Contemporary'
		);
	});
});

describe('the three areas', () => {
	const bar = (items: typeof teamWorkspace) => items.filter((i) => i.bar).map((i) => i.href);
	const area = (section: string) =>
		teamWorkspace.filter((i) => i.section === section).map((i) => i.href);

	it('groups the areas into Services, Academy and Tools', () => {
		expect(area('schedule')).toEqual(['/my', '/my/schedule/next', '/my/events', '/my/for-you']);
		expect(area('academy')).toEqual(['/my/learn']);
		expect(area('team')).toEqual([
			'/my/team/people',
			'/my/insights',
			'/my/news',
			'/my/series',
			'/my/chat',
			'/my/faith',
			'/my/requests',
			'/my/shoots',
			'/my/brand',
			'/my/galleries',
			'/my/social',
			'/my/gear',
			'/my/todos',
			'/my/help',
			'/my/details',
			'/my/settings'
		]);
		// The person's own utilities sit at the sidebar's foot, apart from the areas.
		expect(teamWorkspace.filter((i) => i.foot).map((i) => i.href)).toEqual([
			'/my/help',
			'/my/details',
			'/my/settings'
		]);
		expect(teamWorkspace.some((i) => i.href === '/my/checklist' || i.href === '/wiki')).toBe(false);
	});

	it('keeps three places in each phone bar', () => {
		expect(bar(teamWorkspace)).toEqual(['/my', '/my/schedule/next', '/my/learn']);
		expect(bar(worshipWorkspace)).toEqual(['/worship-team', '/worship-team/band', '/my/learn']);
	});

	it('gives the Worship bar Overview, Band, Academy, and Schedule back to someone with no Band', () => {
		const hrefs = (items: readonly { href: string }[]) => items.map((i) => i.href);
		const band = worshipItemsFor(['worship:member'] as never, false, true);
		expect(hrefs(worshipBar(band))).toEqual(['/worship-team', '/worship-team/band', '/my/learn']);
		const noBand = worshipItemsFor(['worship:member'] as never, false, false);
		expect(hrefs(worshipBar(noBand))).toEqual(['/worship-team', '/my/schedule/next', '/my/learn']);
	});

	it('keeps Social lit on the formats, playbook and look-back views', () => {
		const lit = (path: string) =>
			teamWorkspace.filter((i) => workspaceCurrent(path, i.href)).map((i) => i.href);
		for (const p of [
			'/my/social',
			'/my/social/formats',
			'/my/social/reviews',
			'/my/social/playbook',
			'/my/social/look-back'
		])
			expect(lit(p), p).toEqual(['/my/social']);
	});

	it('lights one item on every team page', () => {
		const lit = (path: string) =>
			teamWorkspace.filter((i) => workspaceCurrent(path, i.href)).map((i) => i.href);
		for (const p of ['/my', '/my/cant-make-it', '/my/check-in', '/my/calendar'])
			expect(lit(p), p).toEqual(['/my']);
		for (const p of ['/my/schedule/next', '/my/schedule/next?tab=order', '/my/checklist'])
			expect(lit(p), p).toEqual(['/my/schedule/next']);
		for (const p of [
			'/my/learn',
			'/my/learn/library',
			'/my/learn/c/booth-basics',
			'/my/training',
			'/wiki',
			'/wiki/troubleshooting/feedback'
		])
			expect(lit(p), p).toEqual(['/my/learn']);
		expect(lit('/my/problem'), '/my/problem').toEqual(['/my/help']);
		expect(lit('/my/details/')).toEqual(['/my/details']);
		expect(lit('/admin')).toEqual([]);
	});

	it('tells /worship-team from a public /worship by whole segment', () => {
		expect(inWorship('/worship-team')).toBe(true);
		expect(inWorship('/worship-team/news')).toBe(true);
		expect(inWorship('/worship')).toBe(false);
		expect(inWorship('/worship/order')).toBe(false);
		expect(inWorship('/worship-teams')).toBe(false);
		expect(worshipCurrent('/worship', '/worship-team')).toBe(false);
	});

	it('lights the worship items, guides under the Academy', () => {
		expect(worshipCurrent('/worship-team', '/worship-team')).toBe(true);
		expect(worshipCurrent('/worship-team/news', '/worship-team')).toBe(false);
		expect(worshipCurrent('/wiki/worship', '/my/learn')).toBe(true);
		expect(worshipCurrent('/my/learn/library', '/my/learn')).toBe(true);
	});

	it('gives the Academy tabs by capability, never job paths without the team', () => {
		const hrefs = (r: Parameters<typeof academyTabs>[0]) => academyTabs(r).map((t) => t.href);
		expect(hrefs(['volunteer'])).toContain('/my/learn/paths');
		expect(hrefs(['guest', 'worship'])).not.toContain('/my/learn/paths');
		// Gear is a Team item, not an Academy tab: five is the most an Academy may have.
		expect(hrefs(['volunteer'])).not.toContain('/my/gear');
		expect(hrefs(['volunteer'])).toHaveLength(4);
		// Team training is the leaders' fifth place: sign-offs or giving learning, never a volunteer.
		expect(hrefs(['volunteer'])).not.toContain('/my/learn/team');
		expect(hrefs(['guest', 'worship'])).not.toContain('/my/learn/team');
		expect(hrefs(['coordinator'])).toContain('/my/learn/team');
		expect(hrefs(['coordinator'])).toHaveLength(5);
		expect(leadsTraining(['volunteer'])).toBe(false);
		expect(leadsTraining(['coordinator'])).toBe(true);
		expect(academyPlace('/my/learn/team').tab).toBe('/my/learn/team');
		expect(hasAcademy(['guest', 'worship'])).toBe(true);
		expect(hasAcademy(['guest', 'viewer'])).toBe(false);
	});
});

describe('the Team groups', () => {
	const inGroup = (id: string) =>
		teamWorkspace.filter((i) => i.group === id && !i.foot).map((i) => i.href);

	it('puts every Team item in one headed group, and the foot utilities in none', () => {
		const team = teamWorkspace.filter((i) => i.section === 'team');
		for (const i of team) {
			if (i.foot) expect(i.group, i.href).toBeUndefined();
			else expect(NAV_GROUP_IDS, i.href).toContain(i.group);
		}
		// Only the Team area has groups.
		expect(teamWorkspace.filter((i) => i.section !== 'team' && i.group)).toEqual([]);
		expect(worshipWorkspace.some((i) => i.group)).toBe(false);
	});

	it('names the groups the audit asked for', () => {
		expect(NAV_GROUPS.map((g) => g.label)).toEqual(['Talk', 'Work', 'Kit', 'People']);
		expect(inGroup('talk').sort()).toEqual(['/my/chat', '/my/faith', '/my/news']);
		expect(inGroup('work').sort()).toEqual(
			['/my/requests', '/my/shoots', '/my/social', '/my/todos'].sort()
		);
		expect(inGroup('kit').sort()).toEqual(['/my/brand', '/my/galleries', '/my/gear']);
		expect(inGroup('people').sort()).toEqual(['/my/insights', '/my/series', '/my/team/people']);
		expect(guestWorkspace.find((i) => i.href === '/my/social?account=youth')?.group).toBe('work');
	});
});

describe('myCalendar', () => {
	it('blocks out arrival to after the service, in church time', () => {
		const ics = myCalendar({
			id: '2026-11-29',
			date: '2026-11-29',
			note: '',
			special: false,
			jobs: [
				{
					role: 'Sound',
					service: 'Traditional',
					time: '11:00',
					arrive: '10:15',
					room: 'Main Sanctuary'
				}
			]
		});
		expect(ics).toContain('DTSTART;TZID=America/New_York:20261129T101500');
		expect(ics).toContain('DTEND;TZID=America/New_York:20261129T121500');
		expect(ics).toContain('SUMMARY:Crestview: Sound\\, Traditional');
		expect(ics.split('\r\n').at(-2)).toBe('END:VCALENDAR');
	});
	it('makes an all-day event for a special service with no regular time', () => {
		const ics = myCalendar({
			id: '2026-12-24#2',
			date: '2026-12-24',
			note: 'Christmas Eve, late service',
			special: true,
			jobs: [
				{ role: 'Stream', service: 'Traditional', time: null, arrive: null, room: 'Main Sanctuary' }
			]
		});
		expect(ics).toContain('DTSTART;VALUE=DATE:20261224');
		expect(ics).toContain('UID:2026-12-24-2-stream-traditional@crestview-media-hub');
	});
	it('gives a special its own start and end, the same clock time either side of a clock change', () => {
		const event = (id: string, note: string) =>
			myCalendar({
				id,
				date: id.slice(0, 10),
				note,
				special: true,
				jobs: [
					{
						role: 'Sound',
						service: 'Traditional',
						time: null,
						arrive: null,
						room: 'Main Sanctuary'
					}
				]
			});
		const times = (ics: string) =>
			[...ics.matchAll(/DT(?:START|END);TZID=America\/New_York:(\S+)/g)].map((m) => m[1]);
		// The clocks go forward on 14 March 2027 and back on 7 November.
		for (const day of ['2027-03-10', '2027-03-17', '2027-11-03', '2027-11-10']) {
			const ymd = day.replaceAll('-', '');
			expect(times(event(day, 'Midweek, 7:00 pm'))).toEqual([`${ymd}T190000`, `${ymd}T201500`]);
		}
		// A late one ends on the next date, and its id is the one it always had.
		const late = event('2026-12-24#2', 'Christmas Eve, 11:00 pm');
		expect(times(late)).toEqual(['20261224T230000', '20261225T001500']);
		expect(late).toContain('UID:2026-12-24-2-sound-traditional@crestview-media-hub');
	});
	it('keeps a line break in a note inside its own line', () => {
		const ics = myCalendar({
			id: '2026-12-24#2',
			date: '2026-12-24',
			note: 'Christmas Eve\r\nLOCATION:Elsewhere\nURL:https://example.com\rX',
			special: true,
			jobs: [
				{ role: 'Stream', service: 'Traditional', time: null, arrive: null, room: 'Main Sanctuary' }
			]
		});
		const lines = ics.split('\r\n');
		expect(lines.filter((l) => l.startsWith('LOCATION:'))).toHaveLength(1);
		expect(lines.some((l) => l.startsWith('URL:') || l === 'X')).toBe(false);
		expect(ics).toContain(
			'SUMMARY:Crestview: Stream\\, Christmas Eve\\nLOCATION:Elsewhere\\nURL:https://example.com\\nX'
		);
	});
});

describe('tick queue', () => {
	const op = (step: string, ticked: boolean, at: string): QueuedTick => ({
		serviceId: '2026-11-29',
		step,
		ticked,
		at
	});
	it('keeps only the latest change per step', () => {
		let q = enqueue([], op('a', true, '1'));
		q = enqueue(q, op('b', true, '2'));
		q = enqueue(q, op('a', false, '3'));
		expect(q).toEqual([op('b', true, '2'), op('a', false, '3')]);
		expect(tickedNow(q, '2026-11-29', 'a', true)).toBe(false);
		expect(tickedNow(q, '2026-11-29', 'c', true)).toBe(true);
	});
	it('drops what was sent, but not a newer change made while sending', () => {
		const sent = [op('a', true, '1'), op('b', true, '2')];
		const now = enqueue(sent, op('a', false, '3'));
		expect(removeSent(now, sent)).toEqual([op('a', false, '3')]);
	});
	it('survives junk and missing storage', () => {
		const mem = new Map<string, string>();
		const storage = {
			getItem: (k: string) => mem.get(k) ?? null,
			setItem: (k: string, v: string) => void mem.set(k, v)
		};
		saveQueue(storage, [op('a', true, '1')]);
		expect(loadQueue(storage)).toEqual([op('a', true, '1')]);
		mem.set('cv-tick-queue', '{nope');
		expect(loadQueue(storage)).toEqual([]);
		mem.set('cv-tick-queue', JSON.stringify([{ step: 1 }, op('b', false, '2')]));
		expect(loadQueue(storage)).toEqual([op('b', false, '2')]);
		expect(loadQueue(undefined)).toEqual([]);
	});

	it('drops ticks only for a lasting refusal, and keeps them for a retry otherwise', () => {
		for (const s of [400, 401, 403, 404, 422]) expect(refusedStatus(s)).toBe(true);
		for (const s of [200, 408, 429, 500, 502, 503]) expect(refusedStatus(s)).toBe(false);
	});
});

describe('academyPlace (one navigation state for the trainers and Practice)', () => {
	it('lights My jobs on every trainer, under its own job', async () => {
		const { academyPlace, workspaceCurrent } = await import('./team.js');
		const jobs: Record<string, string> = {
			'/my/learn/desk': 'Sound',
			'/my/learn/slides': 'ProPresenter',
			'/my/learn/stream/': 'Stream'
		};
		for (const p of Object.keys(jobs)) {
			const place = academyPlace(p);
			expect(place.tab, p).toBe('/my/learn/paths');
			expect(
				place.crumbs.map((c) => c.label),
				p
			).toEqual(['Academy', 'My jobs', jobs[p]]);
			// On a phone the one way back is the job's own page.
			expect(place.back?.label, p).toBe(jobs[p]);
			expect(place.back?.href, p).toMatch(/^\/my\/learn\/paths\?job=/);
			// The sidebar and the phone bar light the one Academy item.
			expect(workspaceCurrent(p, '/my/learn'), p).toBe(true);
			expect(workspaceCurrent(p, '/my'), p).toBe(false);
		}
		// Practice drills are a Library kind (ACADEMY-PLAN phase 3).
		expect(academyPlace('/my/learn/practice')).toEqual({
			tab: '/my/learn/library',
			crumbs: [
				{ href: '/my/learn', label: 'Academy' },
				{ href: '/my/learn/library', label: 'Library' }
			],
			back: { href: '/my/learn/library', label: 'Library' }
		});
		expect(academyPlace('/my/learn/practice/on-cue').tab).toBe('/my/learn/library');
		expect(academyPlace('/my/learn/practice/on-cue').back).toEqual({
			href: '/my/learn/practice',
			label: 'Practice'
		});
	});
	it('keeps every tab page on its own tab', async () => {
		const { academyPlace } = await import('./team.js');
		expect(academyPlace('/my/learn').tab).toBe('/my/learn');
		expect(academyPlace('/my/learn/library').tab).toBe('/my/learn/library');
		expect(academyPlace('/my/learn/library').crumbs).toHaveLength(1);
		expect(academyPlace('/my/learn/c/booth-basics').tab).toBe('/my/learn/library');
		expect(academyPlace('/my/learn/progress').tab).toBe('/my/learn/progress');
		expect(academyPlace('/wiki/sound/basics').tab).toBe('/my/learn/library');
		expect(academyPlace('/wiki').crumbs.map((c) => c.label)).toEqual(['Academy', 'Library']);
		expect(academyPlace('/my/learn/deskx').tab).toBe('/my/learn');
	});
	it('gives deep pages one way back and tab pages none (wave 2.4)', async () => {
		const { academyPlace } = await import('./team.js');
		for (const p of ['/my/learn', '/my/learn/library', '/my/learn/paths', '/my/learn/progress'])
			expect(academyPlace(p).back, p).toBeUndefined();
		expect(academyPlace('/my/learn/c/booth-basics').back).toEqual({
			href: '/my/learn/library',
			label: 'Library'
		});
		expect(academyPlace('/my/learn/c/booth-basics/l1').back?.href).toBe('/my/learn/c/booth-basics');
		expect(academyPlace('/my/learn/c/booth-basics/quiz').back?.href).toBe(
			'/my/learn/c/booth-basics'
		);
	});
});

describe('namesAreMany', () => {
	it('tells one name from a list, so the leaders "have" it, a lone leader "has" it', () => {
		expect(namesAreMany('Josh')).toBe(false);
		expect(namesAreMany('')).toBe(false);
		expect(namesAreMany('Josh and Leslie')).toBe(true);
		expect(namesAreMany('Josh, Leslie, Pat')).toBe(true);
		expect(namesAreMany('Josh or Leslie')).toBe(true);
	});
});
