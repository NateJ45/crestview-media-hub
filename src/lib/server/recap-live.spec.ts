// The Live Sunday seam: nothing when it is not in the build, its own words when it is.
import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { liveRunFor, liveSourceFrom, type RunLike } from './recap-live';

const run: RunLike = {
	service: 'Traditional',
	state: 'ended',
	minutes: 58,
	planned: 3,
	reached: 2,
	rows: [
		{ title: 'Welcome', firstAt: '2027-01-10T14:30:00.000Z' },
		{ title: 'Offering', firstAt: null }
	],
	report: { good: 'Good start.', bad: '', fix: 'Check the battery.\nOpen early.' }
};

describe('the Live Sunday seam', () => {
	it('gives nothing while Live Sunday is not there', async () => {
		expect(await liveRunFor(memoryD1(), '2027-01-10')).toBeNull();
		expect(await liveSourceFrom({})(memoryD1(), '2027-01-10')).toBeNull();
	});
	it("turns ended runs into a timeline and the report's own words", async () => {
		const source = liveSourceFrom({
			runsOn: async () => [{}],
			summarise: async () => run
		});
		const got = await source(memoryD1(), '2027-01-10');
		expect(got!.summary).toBe('Traditional: 58 minutes, 2 of 3 items.');
		expect(got!.timeline).toEqual([{ at: '9:30 AM', label: 'Traditional: Welcome' }]);
		expect(got!.report).toEqual(['Went well: Good start.']);
		expect(got!.nextTime).toEqual(['Check the battery.', 'Open early.']);
	});
	it('ignores a run still going', async () => {
		const source = liveSourceFrom({
			runsOn: async () => [{}],
			summarise: async () => ({ ...run, state: 'live' })
		});
		expect(await source(memoryD1(), '2027-01-10')).toBeNull();
	});
});
