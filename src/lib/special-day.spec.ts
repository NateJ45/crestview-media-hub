import { describe, expect, it } from 'vitest';
import { dayKind, noteHasTime } from './special-day';

describe('dayKind', () => {
	it('an ordinary Sunday keeps the usual title', () => {
		const k = dayKind('2026-12-06', [{ special: false }]);
		expect(k).toMatchObject({ special: false, notSunday: false, title: "This Sunday's team" });
	});
	it('a Saturday special service is named by its day', () => {
		const k = dayKind('2026-12-05', [{ special: true }]);
		expect(k).toMatchObject({
			special: true,
			notSunday: true,
			weekday: 'Saturday',
			title: "Saturday's team"
		});
	});
	it('a special service on a Sunday is still Sunday', () => {
		expect(dayKind('2026-12-13', [{ special: true }])).toMatchObject({
			special: true,
			notSunday: false
		});
	});
	it('a day with an ordinary row is not special', () => {
		expect(dayKind('2026-12-06', [{ special: true }, { special: false }]).special).toBe(false);
	});
	it('no date is the empty state', () => {
		expect(dayKind(null, []).notSunday).toBe(false);
	});
});

describe('noteHasTime', () => {
	it.each(['Brass band concert, 7:00 pm', 'Carols 7pm', 'Wedding 14:30'])('%s', (n) =>
		expect(noteHasTime(n)).toBe(true)
	);
	it.each(['Special service', 'Christmas Eve', ''])('%s', (n) =>
		expect(noteHasTime(n)).toBe(false)
	);
});
