import { describe, expect, it } from 'vitest';
import { readPlanDays, readPsalms } from './texts.js';

describe('faith text readers keep the longest real entries whole', () => {
	it('keeps a psalm as long as Psalm 119 (about 14,000 characters)', () => {
		const text = 'Placeholder verse. '.repeat(750);
		expect(text.length).toBeGreaterThan(13_853);
		const out = readPsalms({ psalms: { '119': { title: 'Psalm 119', text } } });
		expect(out['119'].text).toBe(text);
	});

	it('keeps seven references on a reading-plan day', () => {
		const refs = ['Gen 1', 'Gen 2', 'Matt 1', 'Ezra 1', 'Acts 1', 'Ps 1', 'Ps 2'];
		const out = readPlanDays({ days: { '06-09': refs } });
		expect(out['06-09']).toEqual(refs);
	});
});
