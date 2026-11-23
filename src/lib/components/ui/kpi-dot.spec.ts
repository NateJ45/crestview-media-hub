import { describe, expect, it } from 'vitest';
import { kpiDot } from './kpi-dot';

describe('kpiDot', () => {
	it('draws an amber dot only for a figure worth a look', () => {
		expect(kpiDot('warn')).toBe('var(--warn)');
		expect(kpiDot('bad')).toBe('var(--warn)');
	});
	it('draws nothing for fine, neutral or decorative tones', () => {
		for (const t of ['ok', 'neutral', 'info', 'sky', undefined] as const) {
			expect(kpiDot(t)).toBeNull();
		}
	});
});
