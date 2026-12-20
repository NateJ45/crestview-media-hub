// A third service added in the hub (docs/FLEXIBLE-SERVICES-PLAN.md): the readers that used to
// know two words show it on the dates that have a seat of it, and nowhere else.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CATALOG, setCatalog } from '#lib/catalog.js';
import { parseCrewRoom, crewRoomId } from '#lib/chat-crew.js';
import { nextSunday } from '#lib/next-sunday.js';
import type { Service, Setup } from '#lib/rota-types.js';
import { fits } from '#lib/rota-draft.js';
import { servicesOn } from '#lib/slots.js';
import { servicesInRange } from './server/db.js';
import { loadThisSunday } from './server/team-sundays.js';

vi.mock('./server/db.js', async (original) => ({
	...(await original<object>()),
	getMeta: vi.fn(async () => ({ setup, version: '1' })),
	servicesInRange: vi.fn()
}));
vi.mock('./server/confirmations.js', async (original) => ({
	...(await original<object>()),
	confirmationsBetween: vi.fn(async () => [])
}));

const ID = 'svc1a2b3c';
const DATE = '2026-12-20';

const setup = {
	services: [
		{ key: 'Traditional', name: 'Traditional', before: '9:00', after: '9:00' },
		{ key: 'Contemporary', name: 'Contemporary', before: '11:00', after: '11:00' }
	]
} as unknown as Setup;

const row = (slots: Record<string, string>) =>
	({
		id: DATE,
		date: DATE,
		special: false,
		note: '',
		standby: '',
		learning: '',
		away: [],
		slots: { tradSound: 'Sam', contSound: 'Pat', photo: '', video: '', ...slots }
	}) as unknown as Service;

beforeEach(() => {
	setCatalog({
		...DEFAULT_CATALOG,
		types: [
			...DEFAULT_CATALOG.types,
			{
				key: ID,
				name: 'Evening',
				placeId: 'main',
				streamed: false,
				time: '17:00',
				retired: false,
				version: 1
			}
		]
	});
});
afterEach(() => setCatalog(null));

describe('a third service', () => {
	const withSeat = row({ [`${ID}:sound:1`]: 'Jordan' });

	it('is on a date only when the date has a seat of it', () => {
		// Only it has a time here, so it is first.
		expect(servicesOn(withSeat.slots, withSeat.date)).toEqual([ID, 'Contemporary', 'Traditional']);
		expect(servicesOn(row({}).slots, withSeat.date)).toEqual(['Contemporary', 'Traditional']);
	});

	it('groups on the next Sunday, after the earlier ones', () => {
		const [day] = nextSunday([withSeat], 'Jordan', setup);
		expect(day.groups.map((g) => [g.service, g.time])).toEqual([
			['Traditional', '9:00'],
			['Contemporary', '11:00'],
			[ID, '17:00']
		]);
	});

	it('groups on the team Sunday', async () => {
		vi.mocked(servicesInRange).mockResolvedValue([withSeat]);
		const team = await loadThisSunday({} as D1Database, 'Jordan', DATE);
		expect(
			team.rows[0].groups.map((g) => [
				g.service,
				g.title,
				g.members.map((m) => m.name).filter(Boolean)
			])
		).toEqual([
			['Traditional', 'Traditional', ['Sam']],
			['Contemporary', 'Contemporary', ['Pat']],
			[ID, ID, ['Jordan']]
		]);
	});

	it('fits a draft only for someone who does both, or has not said', () => {
		expect(fits('', ID)).toBe('yes');
		expect(fits('Both', ID)).toBe('yes');
		expect(fits('Traditional', ID)).toBe('no');
		expect(fits('Contemporary', ID)).toBe('no');
	});

	it('has its own crew room, and the first two keep theirs', () => {
		expect(crewRoomId(DATE, ID)).toBe(`sunday:${DATE}:${ID}`);
		expect(parseCrewRoom(`sunday:${DATE}:${ID}`)?.service).toBe(ID);
		expect(crewRoomId(DATE, 'Traditional')).toBe(`sunday:${DATE}:traditional`);
	});
});
