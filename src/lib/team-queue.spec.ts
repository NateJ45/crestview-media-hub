import { describe, expect, it } from 'vitest';
import { freshEnquiry, rankWaiting, type QueueItem } from './admin-queue.js';
import { mergeDesks, teamWords, worshipQueue } from './team-queue.js';

const row = (o: Partial<QueueItem> & Pick<QueueItem, 'id' | 'key'>): QueueItem => ({
	kind: 'K',
	when: 'later',
	waiting: false,
	decide: null,
	title: o.id,
	detail: '',
	href: '/admin',
	icon: 'calendar',
	...o
});

describe('rankWaiting', () => {
	it('puts people waiting before checks inside each group, keeping order otherwise', () => {
		const rows = [
			row({ id: 'order', key: 'order', when: 'sunday' }),
			row({ id: 'prep', key: 'prep', when: 'sunday' }),
			row({ id: 'cant', key: 'cant', when: 'sunday', waiting: true }),
			row({ id: 'upkeep', key: 'upkeep', when: 'later' }),
			row({ id: 'enq', key: 'enquiries', when: 'later', waiting: true }),
			row({ id: 'fault', key: 'faults', when: 'today' })
		];
		expect(rankWaiting(rows).map((r) => r.id)).toEqual([
			'fault',
			'cant',
			'order',
			'prep',
			'enq',
			'upkeep'
		]);
	});

	it('counts an enquiry as fresh for three days', () => {
		const now = Date.parse('2026-12-11T12:00:00Z');
		expect(freshEnquiry('2026-12-10T12:00:00Z', now)).toBe(true);
		expect(freshEnquiry('2026-12-07T12:00:00Z', now)).toBe(false);
		expect(freshEnquiry(null, now)).toBe(false);
	});
});

describe('mergeDesks', () => {
	const av = [
		row({ id: 'cant:1', key: 'cant', decide: 'gap', waiting: true, when: 'sunday' }),
		row({ id: 'requests', key: 'requests' }),
		row({ id: 'band', key: 'band', when: 'sunday' })
	];
	const creative = [
		row({ id: 'requests', key: 'requests' }),
		row({ id: 'shoots', key: 'shoots', decide: null, href: '/admin/shoots' }),
		row({ id: 'enquiries:7', key: 'enquiries', decide: 'enquiry', waiting: true })
	];
	const worship = [row({ id: 'band:2026-12-13:Contemporary', key: 'band', when: 'sunday' })];

	it('shows a row both desks carry once, wearing both teams', () => {
		const all = mergeDesks('av', [
			{ team: 'creative', items: creative },
			{ team: 'av', items: av }
		]);
		expect(all.filter((r) => r.id === 'requests')).toHaveLength(1);
		expect(all.find((r) => r.id === 'requests')!.teams).toEqual(['av', 'creative']);
		expect(new Set(all.map((r) => r.id)).size).toBe(all.length);
	});

	it("keeps the page's own decisions and sends other desks' rows to their page", () => {
		const all = mergeDesks('av', [
			{ team: 'av', items: av },
			{ team: 'creative', items: creative }
		]);
		expect(all.find((r) => r.id === 'cant:1')!.decide).toBe('gap');
		expect(all.find((r) => r.id === 'enquiries:7')).toMatchObject({
			decide: null,
			teams: ['creative']
		});
	});

	it("lets the Worship desk's band rows stand in for the AV summary row", () => {
		const all = mergeDesks('av', [
			{ team: 'av', items: av },
			{ team: 'worship', items: worship }
		]);
		expect(all.map((r) => r.id)).not.toContain('band');
		expect(all.map((r) => r.id)).toContain('band:2026-12-13:Contemporary');
	});

	it('names teams in words', () => {
		expect(teamWords(['av'])).toBe('AV');
		expect(teamWords(['av', 'creative', 'worship'])).toBe('AV, Creative and Worship');
	});
});

describe('worshipQueue', () => {
	const now = Date.parse('2026-12-11T12:00:00Z');
	const q = worshipQueue({
		nextDate: '2026-12-13',
		short: [
			{
				date: '2026-12-13',
				day: 'Sun, Dec 13',
				label: 'Contemporary',
				needs: ['a voice'],
				words: []
			},
			{ date: '2026-12-20', day: 'Sun, Dec 20', label: 'Contemporary', needs: [], words: ['x'] }
		],
		declines: [{ date: '2026-12-13', day: 'Sun, Dec 13', first: 'Jordan', position: 'Lead vocal' }],
		offers: [],
		swaps: [],
		signups: [{ id: '4', name: 'Taylor', job: 'Band', when: '2026-12-10T12:00:00Z' }],
		now
	});

	it('puts a new sign-up in the top group and a drop-out before a short band', () => {
		expect(q.map((r) => [r.key, r.when])).toEqual([
			['band-signups', 'today'],
			['band-cant', 'sunday'],
			['band', 'sunday'],
			['band', 'later']
		]);
		expect(q[0]).toMatchObject({ title: 'Taylor signed up', href: '/admin/enquiries?open=4' });
		expect(q[0].detail).toMatch(/^Band\. Waiting since /);
		expect(q[1].title).toBe("Jordan can't make Sun, Dec 13");
		expect(q.every((r) => r.decide === null)).toBe(true);
	});
});
