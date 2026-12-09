import { describe, expect, it } from 'vitest';
import type { Service } from '#lib/rota-types.js';
import { firstNames, nextRows, nextSunday } from './next-sunday';

const row = (date: string, over: Partial<Service> = {}): Service =>
	({
		id: date,
		date,
		special: false,
		note: '',
		slots: { tradSound: 'Sam Example', tradPro: '', contSound: 'Sam Other', contPro: '—' },
		standby: 'Pat Example',
		learning: '',
		away: ['Jordan Example'],
		...over
	}) as unknown as Service;

describe('next Sunday', () => {
	it('keeps the next usual Sunday and any special service before it', () => {
		const rows = [row('2026-01-03', { special: true }), row('2026-01-04'), row('2026-01-11')];
		expect(nextRows(rows).map((r) => r.date)).toEqual(['2026-01-03', '2026-01-04']);
	});

	it('uses first names, with an initial only where two share one', () => {
		const short = firstNames(['Sam Example', 'Sam Other', 'Pat Example', '—', '']);
		expect(short('Sam Example')).toBe('Sam E.');
		expect(short('Sam Other')).toBe('Sam O.');
		expect(short('Pat Example')).toBe('Pat');
		expect(short('—')).toBe('');
	});

	it('never carries away dates or surnames', () => {
		const days = nextSunday([row('2026-01-04')], 'Sam Example', null);
		const sent = JSON.stringify(days);
		expect(sent).not.toMatch(/Jordan|Example|Other|away/);
		expect(days[0].standby).toBe('Pat');
		expect(days[0].groups.flatMap((g) => g.jobs).some((j) => j.mine)).toBe(true);
	});
});
