import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { tvCrew, tvDate } from './booth-tv';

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
		expect(server).toContain('tvCrew(team)');
	});
	it('the screen has nothing to press and never beats for the caller', () => {
		const tv = readFileSync('src/lib/components/live/BoothTv.svelte', 'utf8');
		expect(tv).toContain('watchOnly: true');
		expect(tv).not.toMatch(/<button|<form|lr\.call\(/);
	});
});
