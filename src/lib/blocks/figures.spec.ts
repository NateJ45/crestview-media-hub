import { describe, expect, it } from 'vitest';
import { figureRows, figuresFrom, JOBS_TO_TRY } from './figures';
import type { FiguresBlock } from './types';

const block: FiguresBlock = {
	id: 'n',
	type: 'figures',
	eyebrow: '',
	title: 'Numbers',
	note: '',
	items: [
		{ figure: 'trained', label: 'Trainings complete' },
		{ figure: 'learning', label: 'Under way' },
		{ figure: 'jobs', label: 'Jobs to try' }
	]
};

describe('figures', () => {
	it('adds up the bench and counts the jobs a newcomer can pick', () => {
		expect(
			figuresFrom([
				{ trained: 3, learning: 2 },
				{ trained: 4, learning: 0 }
			])
		).toEqual({
			trained: 7,
			learning: 2
		});
		expect(JOBS_TO_TRY).toBe(12);
	});

	it('leaves a live row out when nothing loaded or it is zero, keeps the fixed ones', () => {
		expect(figureRows(block, {}).map((r) => r.value)).toEqual([JOBS_TO_TRY]);
		const rows = figureRows(block, { figures: { trained: 20, learning: 0 } });
		expect(rows.map((r) => r.value)).toEqual([20, JOBS_TO_TRY]);
	});
});
