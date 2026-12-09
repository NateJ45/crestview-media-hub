// "I'm here": the window, the check-in rules, undo, the board, the daily counts and the switch,
// over the real migrations (node:sqlite) and the fixture rota (placeholder names).
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { ARRIVALS_OPEN_BEFORE, UNDO_MINUTES, arrivalWindow, arrivalsOn } from '#lib/arrivals.js';
import { can } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { churchTimeToUtc } from '#lib/service-status.js';
import {
	arrivalBoard,
	checkIn,
	hereState,
	imHere,
	liveArrival,
	requireArrivalsOn,
	stationTap,
	undoCheckIn,
	windowFor
} from './arrivals';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { seedChecklists } from './checklists.testutil';
import { computeStats } from './stats';

// 2026-11-22 is before the swap date: Traditional 9:30, Contemporary 11:00 (church time, EST).
const DAY = '2026-11-22';
// Pat holds Traditional sound: the checklist says arrive 45 minutes before, so the button opens
// at 7:45 (465) and the service ends 75 minutes after 9:30, at 10:45 (645).
const OPEN = 465;
const CLOSE = 645;
const at = (minutes: number, date = DAY) => {
	const h = String(Math.floor(minutes / 60)).padStart(2, '0');
	const m = String(minutes % 60).padStart(2, '0');
	return churchTimeToUtc(date, `${h}:${m}`)!;
};

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	await seedChecklists(db);
});

const live = () => db.raw.prepare(`SELECT * FROM arrivals WHERE undone_at IS NULL`).all();

describe('the pure window', () => {
	it('opens 60 minutes before the earliest arrive-by and ends 75 minutes after the last start', () => {
		expect(ARRIVALS_OPEN_BEFORE).toBe(60);
		expect(arrivalWindow([525], [570])).toEqual({ open: 465, close: 645 });
		expect(arrivalWindow([525, 540], [570, 660])).toEqual({ open: 465, close: 735 });
	});
	it('counts the whole day when no service has a time', () => {
		expect(arrivalWindow([], [])).toEqual({ open: 0, close: 1439 });
	});
	it('is on only for exactly "on"', () => {
		expect(arrivalsOn({ ARRIVALS: 'on' })).toBe(true);
		for (const v of [undefined, '', 'ON', 'true', '1', 'off']) {
			expect(arrivalsOn({ ARRIVALS: v })).toBe(false);
		}
	});
});

describe('windowFor', () => {
	it('uses the checklist minutes and the person own service', async () => {
		expect(await windowFor(db, 'Pat', DAY)).toEqual({ open: OPEN, close: CLOSE });
	});
	it('covers both services for Photo and Video', async () => {
		// Casey: whole Sunday, arrive 30 minutes before 9:30, last service 11:00.
		expect(await windowFor(db, 'Casey', DAY)).toEqual({ open: 480, close: 735 });
	});
	it('gives a standby the first service minus 45 minutes', async () => {
		// 2026-11-29: after the swap, Contemporary is at 9:00 and Riley stands by.
		expect(await windowFor(db, 'Riley', '2026-11-29')).toEqual({ open: 435, close: 735 });
	});
	it('is null for nobody on the day, a name not on the rota, and someone marked away', async () => {
		expect(await windowFor(db, 'Pat', '2026-11-21')).toBeNull();
		expect(await windowFor(db, 'Sam', DAY)).toBeNull();
		expect(await windowFor(db, 'Riley', DAY)).toBeNull();
		expect(await windowFor(db, '', DAY)).toBeNull();
	});
});

describe('checkIn', () => {
	it('refuses a minute before the window and accepts the first and last minutes', async () => {
		expect(await checkIn(db, 'Pat', at(OPEN - 1))).toMatchObject({
			ok: false,
			message: expect.stringContaining('opens at 7:45 am')
		});
		expect(await liveArrival(db, 'Pat', DAY)).toBeNull();
		expect(await checkIn(db, 'Pat', at(OPEN))).toMatchObject({ ok: true });
		expect(await undoCheckIn(db, 'Pat', at(OPEN))).toMatchObject({ ok: true });
		expect(await checkIn(db, 'Pat', at(CLOSE))).toMatchObject({ ok: true });
	});

	it('refuses once the service has ended', async () => {
		expect(await checkIn(db, 'Pat', at(CLOSE + 1))).toMatchObject({
			ok: false,
			message: "Today's services are over."
		});
		expect(live()).toHaveLength(0);
	});

	it('refuses the wrong day: only the church today counts', async () => {
		// The Sunday exists on the rota copy, but it is the day before.
		expect(await checkIn(db, 'Pat', at(OPEN + 30, '2026-11-21'))).toMatchObject({ ok: false });
		expect(live()).toHaveLength(0);
	});

	it('refuses someone not on the rota that day, and someone away', async () => {
		expect(await checkIn(db, 'Sam', at(OPEN + 30))).toMatchObject({ ok: false });
		expect(await checkIn(db, 'Riley', at(OPEN + 30))).toMatchObject({ ok: false });
		expect(live()).toHaveLength(0);
	});

	it('lets a standby check in', async () => {
		expect(await checkIn(db, 'Riley', at(500, '2026-11-29'), 'qr')).toMatchObject({ ok: true });
		expect(live()).toMatchObject([{ person: 'Riley', date: '2026-11-29', source: 'qr' }]);
	});

	it('a double tap keeps one live row, one audit line and says the same words', async () => {
		const a = await checkIn(db, 'Pat', at(OPEN + 10));
		const b = await checkIn(db, 'Pat', at(OPEN + 11));
		expect(a).toMatchObject({ ok: true });
		expect(b).toEqual(a);
		expect(live()).toHaveLength(1);
		expect(db.raw.prepare(`SELECT action FROM audit WHERE action = 'arrive'`).all()).toHaveLength(
			1
		);
	});

	it('the database refuses a second live row for the same person and day', () => {
		const ins = () =>
			db.raw
				.prepare(
					`INSERT INTO arrivals (date, person, checked_in_at, source) VALUES ('2026-11-22', 'Pat', 'x', 'button')`
				)
				.run();
		ins();
		expect(ins).toThrow();
	});

	it('records the source and says the church time', async () => {
		const r = await checkIn(db, 'Pat', at(OPEN + 5), 'qr');
		expect(r).toEqual({ ok: true, message: "You're checked in, 7:50 AM." });
		expect(live()).toMatchObject([{ source: 'qr' }]);
	});
});

describe('undoCheckIn', () => {
	it('marks the row, deletes nothing, and a new check-in makes a second row', async () => {
		await checkIn(db, 'Pat', at(OPEN + 10));
		expect(await undoCheckIn(db, 'Pat', at(OPEN + 12))).toMatchObject({ ok: true });
		expect(await liveArrival(db, 'Pat', DAY)).toBeNull();
		expect(await checkIn(db, 'Pat', at(OPEN + 14))).toMatchObject({ ok: true });
		const all = db.raw.prepare(`SELECT undone_at FROM arrivals ORDER BY id`).all();
		expect(all).toHaveLength(2);
		expect(all[0].undone_at).not.toBeNull();
		expect(all[1].undone_at).toBeNull();
		expect(live()).toHaveLength(1);
	});

	it(`only works for ${UNDO_MINUTES} minutes`, async () => {
		await checkIn(db, 'Pat', at(OPEN + 10));
		expect(await undoCheckIn(db, 'Pat', at(OPEN + 10 + UNDO_MINUTES + 1))).toMatchObject({
			ok: false
		});
		expect(live()).toHaveLength(1);
	});

	it('is harmless with nothing to undo', async () => {
		expect(await undoCheckIn(db, 'Pat', at(OPEN))).toMatchObject({ ok: true });
	});
});

describe('hereState and GET', () => {
	it('reads only: no row is written by looking', async () => {
		const s = await hereState(db, 'Pat', at(OPEN + 10));
		expect(s).toMatchObject({
			date: DAY,
			checkedInAt: null,
			undoUntil: null,
			opensWords: '7:45 am'
		});
		expect(s!.opensAt).toBe(at(OPEN).toISOString());
		expect(s!.closesAt).toBe(at(CLOSE).toISOString());
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM arrivals`).get()).toEqual({ n: 0 });
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM audit`).get()).toEqual({ n: 0 });
	});
	it('shows the check-in and when Undo ends', async () => {
		await checkIn(db, 'Pat', at(OPEN + 10));
		const s = await hereState(db, 'Pat', at(OPEN + 11));
		expect(s?.checkedInAt).toBe(at(OPEN + 10).toISOString());
		expect(s?.undoUntil).toBe(at(OPEN + 10 + UNDO_MINUTES).toISOString());
	});
	it('is null for someone not on today', async () => {
		expect(await hereState(db, 'Sam', at(OPEN))).toBeNull();
	});
	it('the route load never calls checkIn, and the routes check the switch first', () => {
		const src = readFileSync('src/routes/(team)/my/here/+page.server.ts', 'utf8');
		const [loadPart, actionsPart] = src.split('export const actions');
		expect(loadPart).not.toMatch(/checkIn\(|undoCheckIn\(/);
		expect(loadPart).toContain('requireArrivalsOn(env)');
		expect(actionsPart.match(/requireArrivalsOn\(env\)/g)).toHaveLength(2);
		const booth = readFileSync('src/routes/(admin)/admin/setup/booth-code/+page.server.ts', 'utf8');
		expect(booth).toContain('requireArrivalsOn(env)');
	});
});

describe('the switch', () => {
	it('is a plain 404 unless ARRIVALS is exactly "on"', () => {
		expect(() => requireArrivalsOn({})).toThrowError(expect.objectContaining({ status: 404 }));
		expect(() => requireArrivalsOn({ ARRIVALS: 'yes' })).toThrowError(
			expect.objectContaining({ status: 404 })
		);
		expect(() => requireArrivalsOn({ ARRIVALS: 'on' })).not.toThrow();
	});
});

describe('survives a sync', () => {
	it('an arrival stays after upsertSnapshot (app-owned)', async () => {
		await checkIn(db, 'Pat', at(OPEN + 10));
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		expect(await liveArrival(db, 'Pat', DAY)).not.toBeNull();
	});
});

describe('the leaders view', () => {
	it('lists who is here with the time and who is not here yet, away people left out', async () => {
		await checkIn(db, 'Pat', at(OPEN + 10));
		const b = (await arrivalBoard(db, DAY))!;
		expect(b.here).toMatchObject([{ person: 'Pat', slots: ['tradSound'], standby: false }]);
		const names = b.notYet.map((p) => p.person);
		expect(names).toContain('Morgan');
		expect(names).not.toContain('Pat');
		expect(names).not.toContain('Riley');
		expect(b.checkedIn).toBe(1);
		expect(b.expected).toBe(b.checkedIn + b.notYet.length);
	});
	it('is null with no row that day', async () => {
		expect(await arrivalBoard(db, '2026-11-21')).toBeNull();
	});
	it('needs rota.read: volunteers and the worship team do not have it', () => {
		expect(can(['coordinator'], 'rota.read')).toBe(true);
		expect(can(['volunteer'], 'rota.read')).toBe(false);
		expect(can(['worship'], 'rota.read')).toBe(false);
		expect(can(['worshipLead'], 'rota.read')).toBe(false);
	});
});

describe('daily counts', () => {
	it('keep two numbers and no name, only when the switch is on', async () => {
		await checkIn(db, 'Pat', at(OPEN + 10));
		const on = await computeStats(db, DAY, { arrivals: true });
		expect(on.arrivals).toMatchObject({ date: DAY, checkedIn: 1 });
		expect(on.arrivals!.expected).toBeGreaterThan(1);
		expect(JSON.stringify(on)).not.toContain('Pat');
		expect((await computeStats(db, DAY)).arrivals).toBeUndefined();
	});
});

describe('one "I\'m here": the arrival and the station presence', () => {
	const station = () =>
		db.raw.prepare(`SELECT service, person, here_at, ready_at FROM live_preflight`).all() as {
			service: string;
			person: string;
			here_at: string;
			ready_at: string | null;
		}[];

	it('one tap records the arrival and says here at the station, with no second tap', async () => {
		expect(await imHere(db, 'Pat', at(OPEN + 10))).toMatchObject({ ok: true });
		expect(live()).toHaveLength(1);
		expect(station().map((r) => [r.person, r.service, r.ready_at])).toEqual([
			['Pat', 'Traditional', null]
		]);
		// A second tap changes nothing.
		await imHere(db, 'Pat', at(OPEN + 12));
		expect(live()).toHaveLength(1);
		expect(station()).toHaveLength(1);
	});

	it('records nothing at all outside the window', async () => {
		expect(await imHere(db, 'Pat', at(OPEN - 1))).toMatchObject({ ok: false });
		expect(live()).toHaveLength(0);
		expect(station()).toHaveLength(0);
	});

	it('with ARRIVALS off the station tap behaves as before and stores no arrival', async () => {
		await stationTap(db, 'Pat', DAY, 'Traditional', 'here', at(OPEN + 10), false);
		expect(live()).toHaveLength(0);
		expect(station()).toHaveLength(1);
	});

	it('a station tap inside the window also records the arrival; outside it does not', async () => {
		await stationTap(db, 'Pat', DAY, 'Traditional', 'here', at(OPEN + 10), true);
		expect(live()).toHaveLength(1);
		await db.raw.exec(`DELETE FROM arrivals; DELETE FROM live_preflight`);
		await stationTap(db, 'Pat', DAY, 'Traditional', 'here', at(OPEN - 30), true);
		expect(live()).toHaveLength(0);
		expect(station()).toHaveLength(1);
	});

	it('undo clears the arrival and the station here it made, but not a ready station', async () => {
		const t = at(OPEN + 10);
		await imHere(db, 'Pat', t);
		expect(await undoCheckIn(db, 'Pat', at(OPEN + 12))).toMatchObject({ ok: true });
		expect(live()).toHaveLength(0);
		expect(station()).toHaveLength(0);
		await imHere(db, 'Pat', at(OPEN + 20));
		await stationTap(db, 'Pat', DAY, 'Traditional', 'ready', at(OPEN + 21), true);
		await undoCheckIn(db, 'Pat', at(OPEN + 22));
		expect(live()).toHaveLength(0);
		expect(station()).toHaveLength(1);
	});

	it('a station tap made before the arrival is not undone with it', async () => {
		await stationTap(db, 'Pat', DAY, 'Traditional', 'here', at(OPEN - 30), true);
		await imHere(db, 'Pat', at(OPEN + 10));
		await undoCheckIn(db, 'Pat', at(OPEN + 11));
		expect(live()).toHaveLength(0);
		expect(station()).toHaveLength(1);
	});
});
