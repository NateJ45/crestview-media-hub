import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { tvCrew, tvDate, tvOrders } from './booth-tv';
import { defaultOrders } from './order-doc.js';

const team = {
	date: '2026-12-06',
	rows: [
		{
			groups: [
				{
					title: 'Contemporary',
					time: '9:00 am',
					room: 'Middle Sanctuary',
					members: [
						{ name: 'Sam Placeholder', role: 'Sound', tone: 'sound' as const, needed: false },
						{ name: '', role: 'ProPresenter', tone: 'pp' as const, needed: true }
					]
				}
			]
		}
	]
};

describe('booth TV crew', () => {
	it('keeps first names and jobs only', () => {
		const c = tvCrew(team);
		expect(c.date).toBe('2026-12-06');
		expect(c.services).toEqual([
			{
				title: 'Contemporary',
				time: '9:00 am',
				room: 'Middle Sanctuary',
				crew: [
					{ role: 'Sound', tone: 'sound', first: 'Sam' },
					{ role: 'ProPresenter', tone: 'pp', first: '' }
				]
			}
		]);
		// Nothing else about a person travels: no surname, "you", confirmations or away.
		expect(JSON.stringify(c)).not.toContain('Placeholder');
		expect(Object.keys(c.services[0].crew[0]).sort()).toEqual(['first', 'role', 'tone']);
	});

	it('words the day for the header', () => {
		expect(tvDate('2026-12-06')).toBe('Sunday, December 6');
		expect(tvDate(null)).toBe('');
	});
});

describe('booth TV route', () => {
	const server = readFileSync('src/routes/booth/+page.server.ts', 'utf8');
	it('needs the booth lamps and live follow, and never asks for away names', () => {
		expect(server).toContain("requireCan(locals, 'booth.status', url)");
		expect(server).toContain("requireCan(locals, 'live.follow', url)");
		expect(server).not.toContain('awayNames: true');
		expect(server).toContain('tvCrew(team, arrived)');
	});
	it('the screen has nothing to press and never beats for the caller', () => {
		const tv = readFileSync('src/lib/components/live/BoothTv.svelte', 'utf8');
		expect(tv).toContain('watchOnly: true');
		expect(tv).not.toMatch(/<button|<form|lr\.call\(/);
	});
});

describe('the booth screen on the day', () => {
	it('says who is here by job, only while arrivals are counted', () => {
		const [svc] = tvCrew(team, new Set(['Sam Placeholder'])).services;
		expect(svc.crew.map((m) => m.here)).toEqual([true, undefined]);
		expect(tvCrew(team).services[0].crew[0]).not.toHaveProperty('here');
	});

	it('names a special service by its note, with its time', () => {
		const special = {
			date: '2026-12-11',
			rows: [{ special: true, note: 'Late carol service, 10:30 pm', groups: team.rows[0].groups }]
		};
		const [svc] = tvCrew(special).services;
		expect([svc.title, svc.time]).toEqual(['Late carol service', '10:30 pm']);
	});

	it('lists the usual order for a Sunday and none for a special service with none', () => {
		const orders = tvOrders(
			[
				{ name: 'Traditional', time: '11:00', special: false, key: '2026-12-11|Traditional' },
				{
					name: 'Late carol service',
					time: '10:30 pm',
					special: true,
					key: '2026-12-11#2|special'
				}
			],
			[
				{ key: '2026-12-11|Traditional', order: defaultOrders().Traditional },
				{ key: '2026-12-11#2|special', order: null }
			]
		);
		expect(orders[0].items?.length).toBeGreaterThan(3);
		expect(orders[1].items).toBeNull();
	});
});
