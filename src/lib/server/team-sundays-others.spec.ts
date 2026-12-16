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
});
