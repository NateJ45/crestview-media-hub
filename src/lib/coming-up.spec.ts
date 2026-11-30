import { describe, expect, it } from 'vitest';
import { mergeComing, type ComingItem } from './coming-up';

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
