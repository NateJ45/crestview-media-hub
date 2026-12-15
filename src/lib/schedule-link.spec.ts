import { describe, expect, it } from 'vitest';
import { SCHEDULE_DESK, scheduleDeskFrom, scheduleWeek } from './schedule-link';

describe('the Schedule desk address', () => {
	it('is the full rota in edit mode, at a Sunday when asked', () => {
		expect(SCHEDULE_DESK).toBe('/my/schedule?edit=1');
		expect(scheduleWeek('2026-12-13')).toBe('/my/schedule?edit=1#week-2026-12-13');
	});

	it('keeps an old address’s query when redirecting', () => {
		expect(scheduleDeskFrom('')).toBe('/my/schedule?edit=1');
		expect(scheduleDeskFrom('?layout=board')).toBe('/my/schedule?layout=board&edit=1');
	});
});

describe('who the old Schedule pages send to the rota', () => {
	it('is everyone /my/schedule opens for, and nobody it would turn away', async () => {
		const { opensScheduleDesk } = await import('./schedule-link');
		const { rolesOf } = await import('#lib/capabilities.js');
		expect(opensScheduleDesk(rolesOf('coordinator'))).toBe(true);
		// A Creative leader off the Roster (flow audit package 1).
		expect(opensScheduleDesk(rolesOf('guest', [], ['creative:member', 'creative:lead']))).toBe(
			true
		);
		expect(opensScheduleDesk(rolesOf('guest'))).toBe(false);
	});
});
