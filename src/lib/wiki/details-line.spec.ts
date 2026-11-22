import { describe, expect, it } from 'vitest';
import { detailsLine } from './details-line';

describe('detailsLine', () => {
	it('sums up the section, jobs and who to ask', () => {
		expect(detailsLine({ area: 'sound', jobs: ['sound', 'stream'], ask: ' Jordan ' })).toBe(
			'Sound · Sound, Stream · Ask Jordan'
		);
		expect(detailsLine({ area: '', jobs: [], ask: '' })).toBe(
			'Section, jobs, search words, who to ask'
		);
	});
});
