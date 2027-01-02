import { describe, expect, it } from 'vitest';
import { othersOn } from './team-sundays.js';
import type { Service } from '#lib/rota-types.js';

// "On with you" on the lead card: a seat marked not needed is a dash, never a name.
describe('othersOn', () => {
	it('leaves out empty seats, the not-needed dash and the person themself', () => {
		const s = {
			slots: {
				tradCamera: 'Sam Rivers',
				tradSound: 'Pat Lee',
				tradStream: '—',
				tradPro: '  ',
				contPro: 'Pat Lee'
			}
		} as unknown as Service;
		const names = othersOn(s, 'Sam Rivers');
		expect(names).toEqual(['Pat']);
		expect(names.join(', ')).not.toContain('—');
	});

	const sunday = (over: object) =>
		({
			slots: { contPro: 'Sam Rivers', tradSound: 'Jamie Lee', tradPro: 'Taylor Example', ...over }
		}) as unknown as Service;

	it('names only the people at the same service', () => {
		expect(othersOn(sunday({}), 'Sam Rivers')).toEqual([]);
		expect(othersOn(sunday({ contSound: 'Pat Lee' }), 'Sam Rivers')).toEqual(['Pat']);
	});

	it('names both teams for someone on both services, and everyone at a special service', () => {
		expect(othersOn(sunday({ tradCamera: 'Sam Rivers' }), 'Sam Rivers').sort()).toEqual([
			'Jamie',
			'Taylor'
		]);
		const special = { ...sunday({}), special: true } as Service;
		expect(othersOn(special, 'Sam Rivers').sort()).toEqual(['Jamie', 'Taylor']);
	});
});
