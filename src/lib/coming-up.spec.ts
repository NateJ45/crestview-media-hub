import { describe, expect, it } from 'vitest';
import { bandDays, mergeComing, teamSundays, type BandSeatIn, type ComingItem } from './coming-up';

const item = (kind: ComingItem['kind'], date: string, key = `${kind}${date}`): ComingItem => ({
	kind,
	key,
	date,
	title: key,
	meta: ''
});

describe('mergeComing', () => {
	it('orders by day, then Sunday, meeting, shoot', () => {
		const out = mergeComing([
			item('shoot', '2026-12-06'),
			item('meeting', '2026-12-06'),
			item('sunday', '2026-12-06'),
			item('meeting', '2026-12-02')
		]);
		expect(out.map((i) => i.kind)).toEqual(['meeting', 'sunday', 'meeting', 'shoot']);
	});

	it('keeps only the first few and does not change its input', () => {
		const many = Array.from({ length: 9 }, (_, i) => item('sunday', `2026-12-${10 + i}`));
		const copy = [...many];
		expect(mergeComing(many)).toHaveLength(6);
		expect(mergeComing(many, 2)).toHaveLength(2);
		expect(many).toEqual(copy);
	});
});

describe('teamSundays (flow audit package 5)', () => {
	const href = { av: '/my', creative: '/my', worship: '/worship-team/band' };
	const seat = (date: string, position: string, over: Partial<BandSeatIn> = {}): BandSeatIn => ({
		date,
		serviceKey: `${date}|t`,
		name: 'Traditional',
		position,
		confirmed: false,
		declined: false,
		...over
	});

	it('puts AV, Creative and band Sundays side by side, one row per team per day', () => {
		const out = teamSundays(
			[
				{ date: '2026-12-13', jobs: [{ slot: 'sound', role: 'Sound' }], confirmed: true },
				{ date: '2026-12-20', jobs: [{ slot: 'photo', role: 'Photos' }] }
			],
			[seat('2026-12-13', 'Keys'), seat('2026-12-13', 'Vocals'), seat('2026-12-20', 'Keys')],
			href
		);
		expect(out.map((r) => [r.date, r.team, r.meta])).toEqual([
			['2026-12-13', 'av', 'Sound'],
			['2026-12-13', 'worship', 'Keys, Vocals'],
			['2026-12-20', 'creative', 'Photos'],
			['2026-12-20', 'worship', 'Keys']
		]);
		expect(out[1].href).toBe('/worship-team/band');
	});

	it('counts a band seat to confirm as needing an answer, and drops one they cannot make', () => {
		const out = teamSundays(
			[],
			[
				seat('2026-12-13', 'Keys'),
				seat('2026-12-20', 'Keys', { confirmed: true }),
				seat('2026-12-27', 'Keys', { declined: true })
			],
			href
		);
		expect(out.map((r) => [r.date, r.toAnswer])).toEqual([
			['2026-12-13', true],
			['2026-12-20', false]
		]);
	});

	it('keeps an AV Sunday with no yes yet as needing an answer', () => {
		const [r] = teamSundays(
			[{ date: '2026-12-13', jobs: [{ slot: 'cam1', role: 'Camera 1' }] }],
			[],
			href
		);
		expect(r).toMatchObject({ team: 'av', toAnswer: true, title: 'Your AV Sunday' });
	});
});

describe('bandDays', () => {
	const seat = (
		date: string,
		name: string,
		position: string,
		confirmed = false,
		declined = false
	) => ({
		date,
		serviceKey: `${date}|${name}`,
		name,
		position,
		confirmed,
		declined
	});
	it('makes one row a day, says to confirm until every seat is answered, and drops declined seats', () => {
		expect(
			bandDays([
				seat('2026-12-20', 'Traditional', 'Keys', true),
				seat('2026-12-13', 'Traditional', 'Keys', true),
				seat('2026-12-13', 'Contemporary', 'Vocals'),
				seat('2026-12-27', 'Traditional', 'Keys', false, true)
			])
		).toEqual([
			{
				key: 'band:2026-12-13',
				date: '2026-12-13',
				services: 'Traditional and Contemporary',
				seats: 'Keys, Vocals',
				toAnswer: true
			},
			{
				key: 'band:2026-12-20',
				date: '2026-12-20',
				services: 'Traditional',
				seats: 'Keys',
				toAnswer: false
			}
		]);
	});
});
