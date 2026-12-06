import { describe, expect, it } from 'vitest';
import { footClear } from './toast-host.js';

describe('footClear', () => {
	it('sits the stack above the sheet footer', () => {
		expect(footClear(900, 836)).toBe(72);
	});

	it("leaves the stylesheet's place with no footer, or one that is not at the foot", () => {
		expect(footClear(900, null)).toBeNull();
		expect(footClear(900, 900)).toBeNull();
		expect(footClear(900, 100)).toBeNull();
		expect(footClear(900, 1200)).toBeNull();
	});
});
