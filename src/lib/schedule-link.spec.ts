import { describe, expect, it } from 'vitest';
import { SCHEDULE_DESK, scheduleDeskFrom, scheduleWeek } from './schedule-link';

describe('the Schedule desk address', () => {
	it('is the full rota in edit mode, at a Sunday when asked', () => {
		expect(SCHEDULE_DESK).toBe('/my/rota?edit=1');
		expect(scheduleWeek('2026-12-13')).toBe('/my/rota?edit=1#week-2026-12-13');
	});

	it('keeps an old address’s query when redirecting', () => {
		expect(scheduleDeskFrom('')).toBe('/my/rota?edit=1');
		expect(scheduleDeskFrom('?layout=board')).toBe('/my/rota?layout=board&edit=1');
	});
});
