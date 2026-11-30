// The per-period counts behind the stats header, over the real migrations (node:sqlite).
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { countByPeriod } from './report-data';

const TODAY = '2026-11-21';
let db: ReturnType<typeof memoryD1>;

const enquiry = (day: string, name: string) =>
	db
		.prepare(
			`INSERT INTO enquiries (created_at, name, contact, job, ip_hash) VALUES (?, ?, 'x', 'sound', 'h')`
		)
		.bind(`${day}T12:00:00.000Z`, name)
		.run();

beforeEach(() => {
	db = memoryD1();
});

describe('countByPeriod', () => {
	it('counts the last N days and the N days before, today included', async () => {
		await enquiry('2026-11-21', 'Sam'); // today: in every period
		await enquiry('2026-10-23', 'Pat'); // 29 days back: still in the 30
		await enquiry('2026-10-22', 'Jordan'); // 30 days back: the 30 days before
		await enquiry('2026-09-24', 'Alex'); // 58 days back: before (30), in the 90
		await enquiry('2026-09-22', 'Casey'); // 60 days back: before the 30 days before
		const c = await countByPeriod(db, 'enquiries', TODAY);
		expect(c[30]).toEqual({ now: 2, before: 2 });
		expect(c[90]).toEqual({ now: 5, before: 0 });
		expect(c[365]).toEqual({ now: 5, before: 0 });
	});

	it('is zero everywhere on an empty table', async () => {
		const c = await countByPeriod(db, 'declines', TODAY);
		expect(c[30]).toEqual({ now: 0, before: 0 });
		expect(c[365]).toEqual({ now: 0, before: 0 });
	});
});
