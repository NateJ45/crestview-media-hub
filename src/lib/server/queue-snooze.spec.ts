// "Remind me later" over the real migrations: per leader, back on its day, capped at the row's
// own day, left out of that leader's count only, and another leader still sees the row.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { hiddenNow } from '#lib/queue-snooze.js';
import { memoryD1 } from './d1-sqlite.testutil.js';
import { todayIso, upsertSnapshot } from './db.js';
import { addEnquiry } from './enquiries.js';
import { needsCount, needsItems } from './rail.js';
import { activeSnoozes, bringBack, snoozeRow } from './queue-snooze.js';
import { clearShortCache } from './short-cache.js';

const now = new Date();
const today = todayIso(now);
const roles = ['coordinator'] as const;
const day = (n: number) => {
	const d = new Date(`${today}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
};

let db: D1Database;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, fixture as unknown as Snapshot);
	clearShortCache();
});

describe('snoozeRow and activeSnoozes', () => {
	it('keeps a row away for one leader only', async () => {
		const until = await snoozeRow(db, 'Pat', 'enquiries', 'three-days', today);
		expect(until).toBe(day(3));
		expect(await activeSnoozes(db, 'Pat', today)).toEqual({ enquiries: day(3) });
		// Another leader has nothing put off.
		expect(await activeSnoozes(db, 'Jordan', today)).toEqual({});
	});

	it('comes back by itself on its day', async () => {
		await snoozeRow(db, 'Pat', 'enquiries', 'tomorrow', today);
		expect(await activeSnoozes(db, 'Pat', today)).toEqual({ enquiries: day(1) });
		expect(await activeSnoozes(db, 'Pat', day(1))).toEqual({});
	});

	it('is capped at the day the row is about', async () => {
		const until = await snoozeRow(db, 'Pat', 'open:x', 'next-week', today, day(2));
		expect(until).toBe(day(2));
		// A row about today cannot be put off, and nothing is stored for it.
		expect(await snoozeRow(db, 'Pat', 'open:y', 'tomorrow', today, today)).toBeNull();
		expect(await activeSnoozes(db, 'Pat', today)).toEqual({ 'open:x': day(2) });
	});

	it('refuses a choice that is not one of the three', async () => {
		expect(await snoozeRow(db, 'Pat', 'enquiries', 'in-a-month', today)).toBeNull();
		expect(await snoozeRow(db, '', 'enquiries', 'tomorrow', today)).toBeNull();
	});

	it('puts a row away again with a later choice, and "Bring back" ends it at once', async () => {
		await snoozeRow(db, 'Pat', 'enquiries', 'tomorrow', today);
		await snoozeRow(db, 'Pat', 'enquiries', 'next-week', today);
		expect(await activeSnoozes(db, 'Pat', today)).toEqual({ enquiries: day(7) });
		await bringBack(db, 'Pat', 'enquiries');
		expect(await activeSnoozes(db, 'Pat', today)).toEqual({});
	});
});

describe('the Needs you count', () => {
	it("leaves out this leader's snoozed rows, and another leader still counts them", async () => {
		await addEnquiry(db, { name: 'Pat 1', contact: 'pat1@example.com', job: 'sound' }, 'ip1', now);
		clearShortCache();
		const all = await needsCount({}, db, roles, today);
		const items = await needsItems({}, db, roles, today);
		expect(items.length).toBe(all);
		const row = items.find((i) => i.key === 'enquiries') ?? items[0];
		expect(row).toBeTruthy();

		await snoozeRow(db, 'Pat', row.id, 'three-days', today, row.date);
		expect(await needsCount({}, db, roles, today, 'av', 'Pat')).toBe(all - 1);
		expect(await needsCount({}, db, roles, today, 'av', 'Jordan')).toBe(all);
		// With no person named, every row counts.
		expect(await needsCount({}, db, roles, today)).toBe(all);

		// Three days on it is back in Pat's count.
		expect(await needsCount({}, db, roles, day(3), 'av', 'Pat')).toBe(
			await needsCount({}, db, roles, day(3), 'av')
		);
	});

	it('never hides a row on or after the day it is about, whatever was stored', () => {
		expect(hiddenNow({ date: today }, day(5), today)).toBe(false);
	});
});
