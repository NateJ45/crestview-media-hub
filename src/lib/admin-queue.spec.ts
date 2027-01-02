import { describe, expect, it } from 'vitest';
import {
	adminQueue,
	agoWords,
	countedRows,
	queueInputFrom,
	shortAge,
	type QueueInput,
	type QueueWhen,
	type QueueSource
} from './admin-queue';

const quiet: QueueInput = {
	cant: [],
	asked: 0,
	offers: [],
	weeks: [],
	enquiries: 0,
	signOffs: [],
	sync: 'ok'
};

const NOW = Date.parse('2026-11-27T12:00:00.000Z');
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

/** The overview data with two Sundays: Nov 29 (next) and Dec 6. Placeholder people. */
const source = (over: Partial<QueueSource> = {}): QueueSource => ({
	confirmCard: { date: '2026-11-29', cant: [] },
	weeks: [],
	offers: [],
	signOffs: [],
	...over
});
const from = (
	over: Partial<QueueSource> = {},
	enquiries: Parameters<typeof queueInputFrom>[1]['enquiries'] = 0
) => adminQueue(queueInputFrom(source(over), { enquiries, day: (d) => d, sync: 'ok', now: NOW }));

describe('the overview queue', () => {
	it('groups each thing by when: today, this Sunday or later, with a kind chip', () => {
		const items = adminQueue({
			...quiet,
			sync: 'offline',
			nextDate: '2026-11-29',
			cant: [{ person: 'Pat', day: 'Sun, Nov 29', date: '2026-11-29' }],
			weeks: [
				{ date: '2026-11-29', day: 'Sun, Nov 29', open: 1 },
				{ date: '2026-12-06', day: 'Sun, Dec 6', open: 3 }
			],
			enquiries: 1,
			flags: 2,
			clips: 3
		});
		const by = Object.fromEntries(items.map((i) => [i.key, [i.when, i.kind]]));
		expect(by.sync).toEqual(['today', 'Rota']);
		expect(by.cant).toEqual(['sunday', 'Cover']);
		expect(by.open).toEqual(['sunday', 'Gap']);
		expect(by.enquiries).toEqual(['later', 'Sign-up']);
		expect(by.flags).toEqual(['later', 'Document']);
		expect(by.clips).toEqual(['later', 'Clip']);
		expect(items.find((i) => i.key === 'clips')).toMatchObject({
			title: "3 sermon clips waiting for the preacher's OK",
			href: '/admin/staff#clips'
		});
		// A caller with only counts gets one row for the soonest Sunday, which carries its date.
		expect(items.find((i) => i.key === 'open')?.date).toBe('2026-11-29');
		// A gap on a later Sunday than the next service day waits.
		const later = adminQueue({
			...quiet,
			nextDate: '2026-11-22',
			weeks: [{ date: '2026-11-29', day: 'Sun, Nov 29', open: 1 }]
		});
		expect(later[0].when).toBe('later');
	});

	it('names a special service by its own name, not the seat its places sit on', () => {
		const slot = {
			id: 'x',
			slot: 'tradCamera',
			place: 'Christmas Eve',
			decline: { person: 'Pat', at: ago(5) }
		};
		const cant = from({ weeks: [{ date: '2026-12-24', slots: [slot] }] });
		expect(cant.find((i) => i.key === 'cant')?.detail).toContain('Camera, Christmas Eve.');
		const offers = from({
			weeks: [{ date: '2026-12-24', slots: [{ ...slot, decline: null }] }],
			offers: [
				{
					status: 'open',
					id: 'o',
					serviceId: 'x',
					slot: 'tradCamera',
					date: '2026-12-24',
					person: 'Jordan',
					job: 'Camera',
					service: 'Traditional',
					createdAt: ago(5)
				}
			]
		});
		expect(offers.find((i) => i.key === 'offers')?.detail).toContain('Christmas Eve');
		expect(JSON.stringify([cant, offers])).not.toContain('Traditional');
	});

	it('has no clips row when none wait', () => {
		expect(adminQueue({ ...quiet, clips: 0 }).some((i) => i.key === 'clips')).toBe(false);
	});

	it('is empty when nothing is waiting', () => {
		expect(adminQueue(quiet)).toEqual([]);
		expect(from()).toEqual([]);
	});

	it('gives every row a unique id', () => {
		const items = adminQueue({
			...quiet,
			sync: 'offline',
			cant: [
				{ person: 'Pat', day: 'Sun, Nov 29' },
				{ person: 'Pat', day: 'Sun, Nov 29' }
			],
			enquiries: 2,
			signOffs: [{ person: 'Sam', job: 'Camera' }]
		});
		expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
	});

	it('puts a broken copy first, then cover, offers, open jobs, enquiries, sign-offs', () => {
		const items = adminQueue({
			...quiet,
			cant: [{ person: 'Pat', day: 'Sun, Nov 29' }],
			offers: [
				{
					id: 'o1',
					person: 'Jordan',
					job: 'Camera',
					service: 'Traditional',
					date: '2026-11-29',
					day: 'Sun, Nov 29',
					gap: '2026-11-29:tradCamera',
					at: ago(120)
				}
			],
			weeks: [
				{ date: '2026-11-29', day: 'Sun, Nov 29', open: 1 },
				{ date: '2026-12-06', day: 'Sun, Dec 6', open: 3 }
			],
			enquiries: 1,
			signOffs: [{ person: 'Sam', job: 'Camera' }],
			sync: 'offline',
			now: NOW
		});
		expect(items.map((i) => i.key)).toEqual([
			'sync',
			'cant',
			'offers',
			'open',
			'enquiries',
			'signoffs'
		]);
		expect(items[1].title).toBe("Pat can't make Sun, Nov 29");
		expect(items[2]).toMatchObject({
			title: 'Jordan offered to do Camera',
			detail: 'Sun, Nov 29, Traditional. Offered 2 hours ago.',
			ago: '2h',
			decide: 'gap',
			ref: 'o1',
			gap: '2026-11-29:tradCamera'
		});
		expect(items[3]).toMatchObject({
			title: '1 open job on Sun, Nov 29',
			detail: '3 more on later Sundays. Open the schedule.',
			href: '/my/schedule?edit=1#week-2026-11-29'
		});
		expect(items[5].href).toBe('/admin/people/Sam');
	});

	it('counts in the plural and sends several sign-offs to the board', () => {
		const items = adminQueue({
			...quiet,
			enquiries: 2,
			signOffs: [
				{ person: 'Sam', job: 'Camera' },
				{ person: 'Pat', job: 'Sound' }
			]
		});
		expect(items.map((i) => i.title)).toEqual(['2 new sign-ups', '2 sign-offs coming up']);
		expect(items[1].href).toBe('/my/learn/team?view=board');
	});
});

describe('one row per piece of work', () => {
	const slot = (id: string, date: string, s: string, more: object = {}) => ({
		id,
		date,
		slot: s,
		candidates: [{ name: 'Jordan' }],
		...more
	});
	const week = (date: string, ...slots: ReturnType<typeof slot>[]) => ({ date, slots });

	it('an offer for a later Sunday lands in Later and opens that Sunday', () => {
		const items = from({
			weeks: [week('2026-12-13', slot('r3', '2026-12-13', 'tradCamera'))],
			offers: [
				{
					status: 'open',
					id: 'o9',
					serviceId: 'r3',
					slot: 'tradCamera',
					person: 'Pat',
					job: 'Camera',
					service: 'Traditional',
					date: '2026-12-13',
					createdAt: ago(30)
				},
				// One filled another way asks nothing.
				{ status: 'stale', id: 'o8', date: '2026-11-29' }
			]
		});
		const offers = items.filter((i) => i.key === 'offers');
		expect(offers).toHaveLength(1);
		expect(offers[0]).toMatchObject({
			when: 'later',
			date: '2026-12-13',
			gap: 'r3:tradCamera',
			ref: 'o9',
			decide: 'gap',
			title: 'Pat offered to do Camera',
			detail: '2026-12-13, Traditional. Offered 30 minutes ago.'
		});
		// The offered job is that row: no second row for the same gap.
		expect(items.filter((i) => i.key === 'open')).toEqual([]);
	});

	it('an open job on the next service day is its own row, with the best fit as the reason', () => {
		const items = from({
			weeks: [
				week(
					'2026-11-29',
					slot('r1', '2026-11-29', 'tradCamera'),
					slot('r1', '2026-11-29', 'tradSound', { candidates: [] }),
					slot('r1', '2026-11-29', 'contSound', {
						candidates: [{ name: 'Sam', beside: true, standby: true }],
						request: {
							status: 'open',
							asked: 'Sam',
							expiresAt: new Date(NOW + 46 * 3_600_000).toISOString()
						}
					})
				),
				week(
					'2026-12-06',
					slot('r2', '2026-12-06', 'tradCamera'),
					slot('r2', '2026-12-06', 'tradPro')
				)
			]
		});
		const open = items.filter((i) => i.key === 'open');
		expect(open.map((i) => [i.title, i.detail, i.when, i.decide])).toEqual([
			[
				'Camera is open on 2026-11-29',
				'Best fit: Jordan, trained, free that day.',
				'sunday',
				'gap'
			],
			['Sound is open on 2026-11-29', 'Nobody free and trained yet.', 'sunday', 'gap'],
			[
				'Sound is open on 2026-11-29',
				'Best fit: Sam, still learning it, standby that day. Sam asked, 46 hours left.',
				'sunday',
				'gap'
			],
			[
				'2 more open jobs on later Sundays',
				'Each one is listed under Later Sundays.',
				'later',
				null
			]
		]);
		expect(open[0].gap).toBe('r1:tradCamera');
		expect(open[3].href).toBe('/admin#later');
	});

	it('a job someone gave up is the cover row only, with the ask and who agreed', () => {
		const items = from({
			weeks: [
				week(
					'2026-11-29',
					slot('r1', '2026-11-29', 'tradCamera', {
						decline: { person: 'Sam', at: ago(180), suggested: '' },
						request: {
							status: 'open',
							asked: 'Pat',
							expiresAt: new Date(NOW + 46 * 3_600_000).toISOString()
						}
					})
				),
				week(
					'2026-12-06',
					slot('r2', '2026-12-06', 'contPro', {
						decline: { person: 'Lee', at: ago(60), suggested: 'Jordan' }
					})
				)
			],
			// An offer for a job that already has its cover row adds no second row.
			offers: [
				{
					status: 'open',
					id: 'o1',
					serviceId: 'r1',
					slot: 'tradCamera',
					person: 'Jordan',
					date: '2026-11-29'
				}
			]
		});
		expect(items.map((i) => i.key)).toEqual(['cant', 'cant']);
		expect(items[0]).toMatchObject({
			title: "Sam can't make 2026-11-29",
			detail: 'Camera, Traditional. Find cover. Pat asked, 46 hours left.',
			when: 'sunday',
			decide: 'gap',
			gap: 'r1:tradCamera',
			ago: '3h'
		});
		expect(items[1]).toMatchObject({
			detail: 'ProPresenter, Contemporary. Find cover. Lee says Jordan said yes.',
			when: 'later'
		});
	});

	it('someone who said no but still holds the job opens the Schedule, not a cover list', () => {
		const [row] = from({
			confirmCard: { date: '2026-11-29', cant: [{ person: 'Pat', slot: 'tradSound' }] }
		});
		expect(row).toMatchObject({
			key: 'cant',
			decide: null,
			href: '/my/schedule?edit=1#week-2026-11-29',
			detail: 'Sound, Traditional. Find cover in the Schedule.'
		});
	});

	it('a job asked in turn is that row only', () => {
		const items = from({
			weeks: [
				week(
					'2026-11-29',
					slot('r1', '2026-11-29', 'tradCamera', {
						cascade: { status: 'running', steps: [{ name: 'Pat', status: 'open' }] }
					}),
					slot('r1', '2026-11-29', 'tradSound', { cascade: { status: 'exhausted', steps: [] } })
				)
			]
		});
		expect(items.map((i) => [i.key, i.gap, i.decide])).toEqual([
			['inturn-out', 'r1:tradSound', 'gap'],
			['inturn', 'r1:tradCamera', 'gap']
		]);
	});

	it('swaps, faults and sign-ups are a row each, decided in place', () => {
		const items = from(
			{
				swaps: [
					{
						id: 's1',
						title: 'Lee and Morgan swap Sound',
						agreedAt: ago(2 * 24 * 60),
						expiresAt: '2026-12-05T15:00:00.000Z'
					},
					{ id: 's2', title: 'Sam and Pat swap Camera', agreedAt: null }
				],
				faults: [
					{ id: 'f1', title: 'Camera 2', what: 'No picture.', from: 'Sam', at: ago(20) },
					{ id: 'f2', title: '', what: 'Hum on the left.', at: ago(90) }
				]
			},
			[{ id: '7', name: 'Jordan', job: 'Camera', when: ago(60 * 26) }]
		);
		// A new sign-up is a person waiting, in the top group for its first days (flow audit
		// package 5): first in Today, before the faults.
		expect(items.map((i) => [i.key, i.ref, i.decide, i.when])).toEqual([
			['enquiries', '7', 'enquiry', 'today'],
			['faults', 'f1', 'fault', 'today'],
			['faults', 'f2', 'fault', 'today'],
			['swaps', 's1', 'swap', 'sunday'],
			['swaps', 's2', 'swap', 'sunday']
		]);
		expect(items[1]).toMatchObject({
			title: 'Camera 2 is stopping someone',
			detail: 'No picture. From Sam, 20 minutes ago.',
			ago: '20m'
		});
		expect(items[2].title).toBe('A fault is stopping someone');
		expect(items[3].detail).toBe('Agreed 2 days ago. Lapses 2026-12-05.');
		expect(items[4].detail).toBe('Approve it to change the rota.');
		// What for and how long only: no contact on the row. Its link opens that person.
		expect(items[0]).toMatchObject({
			title: 'Jordan signed up',
			detail: 'Camera. Waiting since yesterday.',
			ago: '1d',
			href: '/admin/enquiries?open=7'
		});
	});

	it('words an age for a row', () => {
		expect([0, 5, 59, 60, 23 * 60, 24 * 60, 72 * 60].map((m) => shortAge(ago(m), NOW))).toEqual([
			'now',
			'5m',
			'59m',
			'1h',
			'23h',
			'1d',
			'3d'
		]);
		expect(shortAge('', NOW)).toBe('');
		expect(agoWords(ago(1), NOW)).toBe('just now');
		expect(agoWords(ago(60), NOW)).toBe('1 hour ago');
		expect(agoWords(null, NOW)).toBe('');
	});
});

describe('events short of crew', () => {
	const ev = (id: string, date: string, open: number) => ({
		id,
		title: `Event ${id}`,
		date,
		day: date,
		open
	});

	it('one event: its title, the day and a link that opens its crew', () => {
		const [row] = adminQueue({ ...quiet, events: [ev('a', '2026-12-10', 2)] });
		expect(row).toMatchObject({
			key: 'events',
			kind: 'Event',
			when: 'later',
			title: 'Event a needs 2 more people',
			detail: '2026-12-10. Put someone in, or ask the team.',
			href: '/my/events?tab=manage&crew=a'
		});
	});

	it('several: a count, the soonest named, the events list; this Sunday when on or before it', () => {
		const [row] = adminQueue({
			...quiet,
			nextDate: '2026-12-06',
			events: [ev('a', '2026-12-05', 1), ev('b', '2026-12-12', 3)]
		});
		expect(row).toMatchObject({
			title: '2 events still need crew',
			detail: 'Soonest: Event a, 2026-12-05.',
			href: '/my/events?tab=manage',
			when: 'sunday'
		});
	});

	it('says nothing when there are none', () => {
		expect(adminQueue({ ...quiet, events: [] })).toEqual([]);
	});
});

describe('gear upkeep due', () => {
	it('one job: its name, where, and a link to the schedule, never urgent', () => {
		const [row] = adminQueue({
			...quiet,
			upkeep: [{ what: 'Replace mic batteries', where: 'Main Sanctuary', overdue: false }]
		});
		expect(row).toMatchObject({ key: 'upkeep', href: '/my/gear/upkeep', kind: 'Upkeep' });
		expect(row.title).toBe('Replace mic batteries is due');
	});

	it('several: a count, the soonest and how many are overdue', () => {
		const [row] = adminQueue({
			...quiet,
			upkeep: [
				{ what: 'Firmware check', where: 'Desk A', overdue: true },
				{ what: 'Clean mics', where: 'Main Sanctuary', overdue: false }
			]
		});
		expect(row.title).toBe('2 gear jobs are due');
		expect(row.detail).toContain('1 overdue');
	});

	it('says nothing when none are due', () => {
		expect(adminQueue({ ...quiet, upkeep: [] })).toEqual([]);
	});
});

describe('countedRows', () => {
	const rows = [
		{ id: 'a', when: 'later' },
		{ id: 'b', when: 'today' },
		{ id: 'c', when: 'today' }
	] as { id: string; when: QueueWhen }[];
	it('counts every row, grouped in the queue order, so the pane and the header agree', () => {
		const all = countedRows(rows, null);
		expect(all).toHaveLength(rows.length);
		expect(all.map((r) => r.id)).toEqual(['b', 'c', 'a']);
	});
	it('counts only the filtered group when a filter is on', () => {
		expect(countedRows(rows, 'later').map((r) => r.id)).toEqual(['a']);
	});
});
