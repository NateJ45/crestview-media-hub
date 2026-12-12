import { describe, expect, it } from 'vitest';
import { orderChange } from './order-doc';

// Round 2 finding 16: the AV order page says what changed, from the leader's publish words.
describe('orderChange', () => {
	it('says the words for a week after the publish', () => {
		expect(
			orderChange({ note: ' Welcome moved up ', at: '2026-12-10T20:00:00Z' }, '2026-12-12')
		).toEqual({ note: 'Welcome moved up', at: '2026-12-10T20:00:00Z' });
	});
	it('says nothing for a publish with no words, an old one, or none', () => {
		expect(orderChange({ note: '  ', at: '2026-12-10T20:00:00Z' }, '2026-12-12')).toBeNull();
		expect(
			orderChange({ note: 'Welcome moved up', at: '2026-11-30T20:00:00Z' }, '2026-12-12')
		).toBeNull();
		expect(orderChange(null, '2026-12-12')).toBeNull();
	});
});
