import { describe, expect, it } from 'vitest';
import { passageIdOf } from './bible-ref';
import { DEFAULT_VERSES } from './daily-verse';

describe('passageIdOf', () => {
	it('reads single verses and ranges inside one chapter', () => {
		expect(passageIdOf('Colossians 3:23-24')).toBe('COL.3.23-COL.3.24');
		expect(passageIdOf('Psalm 90:17')).toBe('PSA.90.17');
		expect(passageIdOf('1 Peter 4:10')).toBe('1PE.4.10');
		expect(passageIdOf('2 Chronicles 15:7')).toBe('2CH.15.7');
		expect(passageIdOf('John 13:14–15')).toBe('JHN.13.14-JHN.13.15');
	});

	it('refuses what it cannot read for certain', () => {
		expect(passageIdOf('Psalm 23')).toBeNull();
		expect(passageIdOf('Placeholder 1:1')).toBeNull();
		expect(passageIdOf('John 3:16-3:17')).toBeNull();
		expect(passageIdOf('John 3:17-16')).toBeNull();
		expect(passageIdOf('')).toBeNull();
	});

	it('reads every built-in reference', () => {
		for (const v of DEFAULT_VERSES) expect(passageIdOf(v.ref), v.ref).not.toBeNull();
	});
});
