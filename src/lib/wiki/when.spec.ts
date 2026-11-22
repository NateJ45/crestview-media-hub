// Dates in words for the guides. Church time is New York.
import { describe, expect, it } from 'vitest';
import { churchDate, inSentence, savedBy } from './when';

describe('churchDate', () => {
	it('says the New York date in words', () => {
		expect(churchDate('2026-11-21T10:00:00Z')).toBe('November 21, 2026');
		// 2am UTC on the 22nd is still the 21st in New York.
		expect(churchDate('2026-11-22T02:00:00Z')).toBe('November 21, 2026');
		expect(churchDate('nonsense')).toBe('');
	});
});

describe('savedBy', () => {
	it('names a person, and words the first import', () => {
		expect(savedBy('Jordan')).toBe('By Jordan');
		expect(savedBy('Import')).toBe('Added when the guides were first brought in');
	});
});

describe('inSentence', () => {
	it('fits a time phrase into a sentence', () => {
		expect(inSentence('Just now')).toBe('just now');
		expect(inSentence('Nov 21, 2:05 PM')).toBe('on Nov 21, 2:05 PM');
	});
});
