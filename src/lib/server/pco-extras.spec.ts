import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { producePcoExtras } from './pco-extras';
import type { ProducerCtx } from './hub-events';

const ENV = { PCO_APP_ID: 'app-placeholder', PCO_SECRET: 'secret-placeholder' };
const THU = new Date('2026-12-10T15:00:00Z');
const MON = new Date('2026-12-14T15:00:00Z');

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

function fake(routes: Record<string, unknown>, status = 200) {
	const asked: string[] = [];
	const fetch: typeof globalThis.fetch = (async (url: string) => {
		asked.push(url);
		const path = url.replace('https://api.planningcenteronline.com', '').split('?')[0];
		if (status !== 200) return new Response('no', { status });
		return path in routes
			? new Response(JSON.stringify(routes[path]))
			: new Response('{}', { status: 404 });
	}) as unknown as typeof fetch;
	return { fetch, asked };
}

const ctx = (f: typeof fetch, now: Date, env: Record<string, unknown> = ENV): ProducerCtx => ({
	db,
	env,
	now,
	fetch: f
});

const PLANS = {
	data: [{ id: '501', attributes: { sort_date: '2026-12-13T14:30:00Z', title: 'Plan' } }]
};
const routes = {
	'/services/v2/service_types': { data: [{ id: '11', attributes: { name: 'Traditional 9:30' } }] },
	'/services/v2/service_types/11/plans': PLANS,
	'/services/v2/service_types/11/plans/501/plan_times': {
		data: [
			{ id: 'a', attributes: { time_type: 'service', starts_at: '2026-12-13T14:30:00Z' } },
			{ id: 'b', attributes: { time_type: 'rehearsal', starts_at: '2026-12-13T13:45:00Z' } }
		]
	},
	'/services/v2/service_types/11/plans/501/team_members': {
		data: [
			{
				id: 'm',
				attributes: { status: 'D', name: 'Sam Placeholder', team_position_name: 'Camera 2' }
			}
		]
	}
};

describe('producePcoExtras', () => {
	it('fetches nothing when secrets are unset', async () => {
		const f = fake(routes);
		expect(await producePcoExtras(ctx(f.fetch, THU, {}))).toEqual([]);
		expect(await producePcoExtras(ctx(f.fetch, THU, { PCO_APP_ID: 'x' }))).toEqual([]);
		expect(f.asked).toEqual([]);
	});

	it('tells plan times and a decline without naming anyone, with stable keys', async () => {
		const f = fake(routes);
		const a = await producePcoExtras(ctx(f.fetch, THU));
		const times = a.find((e) => e.kind === 'pco-plan-times')!;
		expect(times.room).toBe('crew');
		expect(times.text).toBe('Planning Center has Traditional at 9:30 and rehearsal at 8:45');
		const dec = a.find((e) => e.kind === 'pco-decline')!;
		expect(dec.room).toBe('leaders');
		expect(dec.href).toBe('/my/schedule?edit=1');
		expect(dec.text).toContain('Camera 2');
		for (const e of a) {
			expect(e.text).not.toMatch(/Sam|Placeholder/);
			expect(e.text).not.toContain('\u2014');
		}
		// Rests for ten minutes, then gives the same keys again.
		expect(await producePcoExtras(ctx(f.fetch, new Date(THU.getTime() + 60_000)))).toEqual([]);
		const b = await producePcoExtras(ctx(f.fetch, new Date(THU.getTime() + 11 * 60_000)));
		expect(b.map((e) => e.key)).toEqual(a.map((e) => e.key));
	});

	it('matches a calendar booking to a hub event by day and title', async () => {
		db.raw
			.prepare(
				`INSERT INTO events (id, team, title, date, start, created_by, created_at, updated_at)
				 VALUES ('ev1', 'av', 'Carol Night', '2026-12-13', '18:00', 'x', 'now', 'now')`
			)
			.run();
		const f = fake({
			'/services/v2/service_types': { data: [] },
			'/calendar/v2/event_instances': {
				data: [
					{
						id: 'i1',
						attributes: { starts_at: '2026-12-13T23:00:00Z' },
						relationships: {
							event: { data: { id: 'e1' } },
							resource_bookings: { data: [{ id: 'b1' }] }
						}
					}
				],
				included: [
					{ type: 'Event', id: 'e1', attributes: { name: 'Carol Night' } },
					{
						type: 'ResourceBooking',
						id: 'b1',
						relationships: { resource: { data: { id: 'r1' } } }
					},
					{ type: 'Resource', id: 'r1', attributes: { name: 'Fellowship Hall' } }
				]
			},
			'/check-ins/v2/events': { data: [] }
		});
		const out = await producePcoExtras(ctx(f.fetch, THU));
		const room = out.find((e) => e.kind === 'pco-room-booking')!;
		expect(room).toMatchObject({ room: 'event', subject: 'ev1' });
		expect(room.text).toBe('Planning Center has Carol Night in Fellowship Hall on Dec 13.');
	});

	it('writes a counts-only check-in line for the last Sunday', async () => {
		const f = fake({
			'/services/v2/service_types': { data: [] },
			'/check-ins/v2/events': { data: [{ id: '7', attributes: {} }] },
			'/check-ins/v2/events/7/event_times': {
				data: [
					{
						id: 't',
						attributes: {
							starts_at: '2026-12-13T14:30:00Z',
							guest_count: 3,
							regular_count: 90,
							volunteer_count: 12
						}
					}
				]
			}
		});
		const out = await producePcoExtras(ctx(f.fetch, MON));
		expect(out).toHaveLength(1);
		expect(out[0]).toMatchObject({
			kind: 'pco-checkins',
			room: 'recap',
			key: 'pco-checkins:2026-12-13'
		});
		expect(out[0].text).toBe(
			'Check-ins for Dec 13: 105 in all, 90 regulars, 3 guests and 12 volunteers.'
		);
	});

	it('never throws on a 500, garbage or a failing fetch', async () => {
		expect(await producePcoExtras(ctx(fake({}, 500).fetch, THU))).toEqual([]);
		db = memoryD1();
		const garbage = (async () => new Response('<<not json')) as unknown as typeof fetch;
		expect(await producePcoExtras(ctx(garbage, THU))).toEqual([]);
		db = memoryD1();
		const boom = (async () => {
			throw new Error('down');
		}) as unknown as typeof fetch;
		expect(await producePcoExtras(ctx(boom, THU))).toEqual([]);
	});
});
