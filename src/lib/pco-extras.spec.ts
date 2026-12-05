import { describe, expect, it } from 'vitest';
import {
	checkinLine,
	declineLine,
	matchHubEvent,
	planTimesLine,
	readCheckinTimes,
	readDeclinedPositions,
	readPlanTimes,
	readRoomBookings,
	sundayBefore,
	sundayFrom
} from './pco-extras';

describe('plan times', () => {
	it('reads service and rehearsal times and writes one line', () => {
		const times = readPlanTimes({
			data: [
				{ id: '1', attributes: { time_type: 'service', starts_at: '2026-12-13T14:30:00Z' } },
				{ id: '2', attributes: { time_type: 'rehearsal', starts_at: '2026-12-13T13:45:00Z' } },
				{ id: '3', attributes: { time_type: 'other', starts_at: '2026-12-13T12:00:00Z' } }
			]
		});
		expect(times).toHaveLength(2);
		expect(planTimesLine('Traditional', times)).toBe(
			'Planning Center has Traditional at 9:30 and rehearsal at 8:45'
		);
	});
	it('gives nothing for garbage', () => {
		for (const g of [null, 5, 'x', {}, { data: 'x' }, { data: [null, 3, {}] }])
			expect(readPlanTimes(g)).toEqual([]);
		expect(planTimesLine('Traditional', [])).toBe('');
	});
});

describe('declines', () => {
	it('keeps only the position of a declined member, never the person', () => {
		const got = readDeclinedPositions({
			data: [
				{
					id: '1',
					attributes: { status: 'D', name: 'Sam Placeholder', team_position_name: 'Camera 2' }
				},
				{
					id: '2',
					attributes: { status: 'C', name: 'Pat Placeholder', team_position_name: 'Sound' }
				}
			]
		});
		expect(got).toEqual(['Camera 2']);
		const line = declineLine('Camera 2', '2026-12-13');
		expect(line).toContain('Camera 2');
		expect(line).toContain('Dec 13');
		expect(line).not.toMatch(/Sam|Placeholder/);
		expect(line).not.toContain('\u2014');
	});
});

describe('room bookings', () => {
	const body = {
		data: [
			{
				id: 'i1',
				attributes: { starts_at: '2026-12-13T23:00:00Z' },
				relationships: {
					event: { data: { id: 'e1' } },
					resource_bookings: { data: [{ id: 'b1' }, { id: 'b2' }] }
				}
			}
		],
		included: [
			{ type: 'Event', id: 'e1', attributes: { name: 'Carol Night' } },
			{ type: 'ResourceBooking', id: 'b1', relationships: { resource: { data: { id: 'r1' } } } },
			{ type: 'ResourceBooking', id: 'b2', relationships: { resource: { data: { id: 'r2' } } } },
			{ type: 'Resource', id: 'r1', attributes: { name: 'Fellowship Hall' } }
		]
	};
	it('lists rooms and flags unresolved resources', () => {
		const [b] = readRoomBookings(body);
		expect(b.rooms).toEqual(['Fellowship Hall']);
		expect(b.unresolved).toEqual(['r2']);
		const [c] = readRoomBookings(body, new Map([['r2', 'Kitchen']]));
		expect(c.rooms).toEqual(['Fellowship Hall', 'Kitchen']);
	});
	it('matches a hub event by day and title', () => {
		const ev = [{ id: 'h1', title: 'Carol night', date: '2026-12-13' }];
		expect(matchHubEvent({ title: 'Carol Night', day: '2026-12-13' }, ev)?.id).toBe('h1');
		expect(matchHubEvent({ title: 'Carol Night', day: '2026-12-14' }, ev)).toBeNull();
		expect(matchHubEvent({ title: 'Other', day: '2026-12-13' }, ev)).toBeNull();
	});
	it('survives garbage', () => {
		expect(readRoomBookings(null)).toEqual([]);
		expect(readRoomBookings({ data: [{ id: 'x' }], included: 'no' })).toEqual([]);
	});
});

describe('check-ins and Sundays', () => {
	it('reads counts only', () => {
		const [t] = readCheckinTimes({
			data: [
				{
					id: '1',
					attributes: {
						starts_at: '2026-12-13T14:30:00Z',
						guest_count: 4,
						regular_count: 100,
						volunteer_count: 20,
						name: 'Not kept'
					}
				}
			]
		});
		expect(t).toMatchObject({ day: '2026-12-13', guests: 4, regulars: 100, volunteers: 20 });
		expect(checkinLine(t.day, t)).toBe(
			'Check-ins for Dec 13: 124 in all, 100 regulars, 4 guests and 20 volunteers.'
		);
	});
	it('finds Sundays', () => {
		expect(sundayFrom('2026-12-10')).toBe('2026-12-13');
		expect(sundayFrom('2026-12-13')).toBe('2026-12-13');
		expect(sundayBefore('2026-12-13')).toBe('2026-12-13');
		expect(sundayBefore('2026-12-12')).toBe('2026-12-06');
	});
});
