// "Your reports, last 30 days": own reports only, in the window, states as stored. Placeholder
// names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { reportFault, setFaultArchived, setFaultState } from './faults';
import { myReports } from './my-faults';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const NOW = new Date('2026-12-03T15:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const send = (person: string, what: string, at: Date, opts: { fixed?: boolean } = {}) =>
	reportFault(db, person, { gearId: null, what, stopping: 'no' }, { now: at, ...opts });

describe('myReports', () => {
	it('lists only the person own reports from the last 30 days, newest first', async () => {
		await send('Sam', 'Old one', daysAgo(40));
		await send('Sam', 'Last week', daysAgo(7));
		await send('Pat', 'Not Sam', daysAgo(2));
		await send('Sam', 'Yesterday', daysAgo(1));
		const rows = await myReports(db, 'Sam', NOW);
		expect(rows.map((r) => r.what)).toEqual(['Yesterday', 'Last week']);
		expect(JSON.stringify(rows)).not.toContain('Pat');
	});

	it('carries the state a leader set, and leaves out archived and self-fixed ones', async () => {
		const a = await send('Sam', 'Looked at', daysAgo(3));
		const b = await send('Sam', 'Mended', daysAgo(4));
		const c = await send('Sam', 'Put away', daysAgo(5));
		await send('Sam', 'Card fixed it', daysAgo(6), { fixed: true });
		if (!a.ok || !b.ok || !c.ok) throw new Error('not sent');
		await setFaultState(db, 'Jordan', a.id, 'looking', NOW);
		await setFaultState(db, 'Jordan', b.id, 'fixed', NOW);
		await setFaultArchived(db, 'Jordan', c.id, true, NOW);
		const rows = await myReports(db, 'Sam', NOW);
		expect(rows.map((r) => [r.what, r.state])).toEqual([
			['Looked at', 'looking'],
			['Mended', 'fixed']
		]);
	});
});
