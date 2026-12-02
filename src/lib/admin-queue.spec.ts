import { describe, expect, it } from 'vitest';
import { adminQueue, type QueueInput } from './admin-queue';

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
