import { describe, expect, it } from 'vitest';
import { adminQueue, queueInputFrom, type QueueInput } from './admin-queue';

const quiet: QueueInput = {
	cant: [],
	asked: 0,
	offers: 0,
	weeks: [],
	enquiries: 0,
	signOffs: [],
	sync: 'ok'
};

describe('the overview queue', () => {
	it('groups each thing by when: today, this Sunday or later, with a kind chip', () => {
		const items = adminQueue({
			...quiet,
			sync: 'offline',
			nextDate: '2026-11-29',
			cant: [{ person: 'Pat', day: 'Sun, Nov 29' }],
			weeks: [
				{ date: '2026-11-29', day: 'Sun, Nov 29', open: 1 },
				{ date: '2026-12-06', day: 'Sun, Dec 6', open: 3 }
			],
			enquiries: 1,
			flags: 2,
			clips: 3
		});
		const by = Object.fromEntries(items.map((i) => [i.key, [i.when, i.kind]]));
		expect(by.sync).toEqual(['today', 'Sheet']);
		expect(by.cant).toEqual(['sunday', 'Cover']);
		expect(by.open).toEqual(['sunday', 'Gap']);
		expect(by.enquiries).toEqual(['later', 'Enquiry']);
		expect(by.flags).toEqual(['later', 'Document']);
		expect(by.clips).toEqual(['later', 'Clip']);
		expect(items.find((i) => i.key === 'clips')).toMatchObject({
			title: "3 sermon clips waiting for the preacher's OK",
			href: '/admin/content/social/clips'
		});
		// The gap row carries its Sunday, so the cover list can open in place.
		expect(items.find((i) => i.key === 'open')?.date).toBe('2026-11-29');
		// A gap on a later Sunday than the next service day waits.
		const later = adminQueue({
			...quiet,
			nextDate: '2026-11-22',
			weeks: [{ date: '2026-11-29', day: 'Sun, Nov 29', open: 1 }]
		});
		expect(later[0].when).toBe('later');
	});

	it('has no clips row when none wait', () => {
		expect(adminQueue({ ...quiet, clips: 0 }).some((i) => i.key === 'clips')).toBe(false);
	});

	it('is empty when nothing is waiting', () => {
		expect(adminQueue(quiet)).toEqual([]);
	});

	it('puts a broken copy first, then cover, offers, open jobs, enquiries, sign-offs', () => {
		const items = adminQueue({
			cant: [{ person: 'Pat', day: 'Sun, Nov 29' }],
			asked: 1,
			offers: 2,
			weeks: [
				{ date: '2026-11-29', day: 'Sun, Nov 29', open: 1 },
				{ date: '2026-12-06', day: 'Sun, Dec 6', open: 3 }
			],
			enquiries: 1,
			signOffs: [{ person: 'Sam', job: 'Camera' }],
			sync: 'offline'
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
		expect(items[1].detail).toBe('Find cover. 1 ask waiting for an answer.');
		expect(items[3]).toMatchObject({
			title: '1 open job on Sun, Nov 29',
			detail: '3 more on later Sundays. Open the schedule.',
			href: '/admin/schedule#week-2026-11-29'
		});
		expect(items[5].href).toBe('/admin/people/Sam');
	});

	it('opens the Sunday an offer is for, not the next Sunday', () => {
		const offers = (dates: string[]) =>
			adminQueue(
				queueInputFrom(
					{
						confirmCard: { date: '2026-11-29', cant: [] },
						weeks: [],
						offers: [
							...dates.map((date) => ({ status: 'open', date })),
							{ status: 'stale', date: '2026-11-29' }
						],
						signOffs: []
					},
					{ enquiries: 0, day: (d) => d, sync: 'ok' }
				)
			).find((i) => i.key === 'offers');
		expect(offers(['2026-12-13'])).toMatchObject({ title: '1 offer to cover', date: '2026-12-13' });
		// Several: the soonest one.
		expect(offers(['2026-12-20', '2026-12-06'])?.date).toBe('2026-12-06');
		// No date known (an older caller): the next Sunday, as before.
		expect(adminQueue({ ...quiet, offers: 1, nextDate: '2026-11-29' })[0].date).toBe('2026-11-29');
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
		expect(items.map((i) => i.title)).toEqual(['2 new enquiries', '2 sign-offs coming up']);
		expect(items[1].href).toBe('/admin/training?view=board');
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
			href: '/admin/events?crew=a'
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
			href: '/admin/events',
			when: 'sunday'
		});
	});

	it('says nothing when there are none', () => {
		expect(adminQueue({ ...quiet, events: [] })).toEqual([]);
	});
});
