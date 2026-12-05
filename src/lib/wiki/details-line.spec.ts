import { describe, expect, it } from 'vitest';
import { detailsLine } from './details-line';

describe('detailsLine', () => {
	it('sums up the section, jobs and who to ask', () => {
		expect(detailsLine({ area: 'sound', jobs: ['sound', 'stream'], ask: ' Jordan ' })).toBe(
			'In Sound · for Sound, Stream · ask Jordan'
		);
		// "Ask" typed into the field is said once, and a jobs-only line still starts with a capital.
		expect(detailsLine({ area: '', jobs: ['sound'], ask: 'Ask Jordan.' })).toBe(
			'For Sound · ask Jordan'
		);
		expect(detailsLine({ area: '', jobs: [], ask: '' })).toBe(
			'Section, jobs, search words, who to ask'
		);
	});
});
