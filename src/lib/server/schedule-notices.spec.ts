// The pull's schedule diff over the fixture rota (placeholder names) and the real migrations:
// the right rows for the right person and none for others, never another name, nothing on
// the first sync, capped, pruned, and it never throws.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Service, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { forYou } from './for-you';
import {
	EVERYONE,
	NEW_SERVICE_AV,
	NEW_SERVICE_CREATIVE,
	noticeDetailFor,
	PERSON_CAP,
	recordScheduleNotices,
	RUN_CAP,
	scheduleNotices,
	stillTrue,
	type NoticeRow
} from './schedule-notices';
import { refreshMirror } from './sync';

const TODAY = '2026-11-21';
const NOW = new Date('2026-11-21T15:00:00.000Z');
// The fixture's services stop on 2027-01-17, so the clock stays on the day it was taken.
beforeAll(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterAll(() => {
	vi.useRealTimers();
});
const base = () => structuredClone(fixture) as Snapshot;
const side = (s: Snapshot) => ({ services: s.services, setup: s.setup });
const rowIn = (s: Snapshot, id: string) => s.services.find((r) => r.id === id)!;
const slots = (r: Service) => r.slots as Record<string, string>;
const forPerson = (rows: NoticeRow[], p: string) => rows.filter((r) => r.person === p);

/** Pat moves from Sound to ProPresenter, Jordan takes Sound, on 22 November. */
function swapped(): Snapshot {
	const next = base();
	const r = rowIn(next, '2026-11-22');
	slots(r).tradSound = 'Jordan';
	slots(r).tradPro = 'Pat';
	return next;
}

describe('the diff', () => {
	it('says nothing without a previous copy, or when nothing changed', () => {
		expect(scheduleNotices({ services: [], setup: null }, base(), TODAY)).toEqual([]);
		expect(scheduleNotices(side(base()), base(), TODAY)).toEqual([]);
	});

	it('tells a Photo-only person about their own Photo job, with no other name', () => {
		const next = base();
		const r = rowIn(next, '2026-11-22');
		slots(r).photo = 'Pat';
		const prev = base();
		slots(rowIn(prev, '2026-11-22')).photo = 'Morgan';
		const rows = scheduleNotices(side(prev), next, TODAY);
		const [pat] = forPerson(rows, 'Pat');
		expect(pat.title).toContain('Photo');
		for (const row of forPerson(rows, 'Pat')) {
			expect(`${row.title} ${row.detail}`).not.toContain('Morgan');
		}
	});

	it('tells each person only about their own change, with no other name', () => {
		const rows = scheduleNotices(side(base()), swapped(), TODAY);
		const [pat] = forPerson(rows, 'Pat');
		expect(pat.title).toContain('changed: now ProPresenter, Traditional');
		expect(pat.detail).toBe('Was Sound, Traditional.');
		const [jordan] = forPerson(rows, 'Jordan');
		expect(jordan.title).toContain('Sound, Traditional');
		// Robin held ProPresenter and is off it; nobody else hears anything.
		expect(forPerson(rows, 'Robin')[0].title).toContain('off the schedule');
		expect(new Set(rows.map((r) => r.person))).toEqual(new Set(['Pat', 'Jordan', 'Robin']));
		for (const row of rows) {
			const others = ['Pat', 'Jordan', 'Robin', 'Morgan', 'Lee'].filter((n) => n !== row.person);
			for (const name of others) expect(`${row.title} ${row.detail}`).not.toContain(name);
		}
	});

	it('ignores past Sundays', () => {
		expect(scheduleNotices(side(base()), swapped(), '2026-11-23')).toEqual([]);
	});

	it('groups a moved start time into one line per person', () => {
		const next = base();
		next.setup.services[0].after = '10:45';
		const rows = scheduleNotices(side(base()), next, TODAY);
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.every((r) => r.title === 'Traditional now starts at 10:45')).toBe(true);
		expect(new Set(rows.map((r) => r.person)).size).toBe(rows.length);
	});

	it('posts new Sundays once for the whole team, and one line to a person put on them', () => {
		const next = base();
		const blank = { ...next.services.at(-1)!, away: [], standby: '', learning: '' };
		for (const date of ['2027-01-24', '2027-01-31']) {
			next.services.push({
				...blank,
				id: date,
				date,
				slots: { ...blank.slots, tradSound: 'Pat', contSound: '', contPro: '' }
			});
		}
		const rows = scheduleNotices(side(base()), next, TODAY);
		const team = forPerson(rows, EVERYONE);
		expect(team).toHaveLength(1);
		expect(team[0].title).toBe('2 new Sundays on the schedule');
		expect(forPerson(rows, 'Pat').map((r) => r.title)).toEqual(['You are on 2 new Sundays']);
	});

	it('tells nobody about a new special service, and still tells a person put on it', () => {
		const next = base();
		next.services.push({
			...next.services[0],
			id: '2027-02-10',
			date: '2027-02-10',
			special: true,
			note: 'Christmas Eve',
			away: [],
			standby: '',
			learning: '',
			slots: Object.fromEntries(Object.keys(next.services[0].slots).map((k) => [k, '']))
		} as unknown as (typeof next.services)[number]);
		expect(scheduleNotices(side(base()), next, TODAY)).toEqual([]);
		next.services.at(-1)!.slots.tradSound = 'Pat';
		const rows = scheduleNotices(side(base()), next, TODAY);
		expect(rows.map((r) => r.person)).toEqual(['Pat']);
	});

	it('caps what one run and one person can get', () => {
		const prev = base();
		const next = base();
		const proto = prev.services.at(-1)!;
		const people = Array.from({ length: 40 }, (_, i) => `Person${i}`);
		prev.people = next.people = people.map((rota) => ({ ...prev.people[0], rota }));
		prev.services = [];
		next.services = [];
		for (let w = 0; w < 30; w++) {
			const date = new Date(Date.UTC(2027, 0, 3 + w * 7)).toISOString().slice(0, 10);
			prev.services.push({ ...proto, id: date, date, standby: '' });
			next.services.push({ ...proto, id: date, date, standby: people[w % 40] });
			for (let p = 0; p < 12; p++) {
				prev.services.push({ ...proto, id: `${date}#${p}`, date, standby: '' });
				next.services.push({ ...proto, id: `${date}#${p}`, date, standby: people[p] });
			}
		}
		const rows = scheduleNotices(side(prev), next, TODAY);
		expect(rows.length).toBeLessThanOrEqual(RUN_CAP);
		expect(forPerson(rows, 'Person0').length).toBeLessThanOrEqual(PERSON_CAP);
	});
});

describe('a job on a day they are away', () => {
	const ID = '2026-11-22';
	/** What Casey reads after one change, as "title | detail". */
	const reads = (was: [string[], boolean], now: [string[], boolean]) => {
		const at = ([held, away]: [string[], boolean]) => {
			const s = base();
			s.people = [{ ...s.people[0], rota: 'Casey' }];
			const r = rowIn(s, ID);
			for (const k of Object.keys(r.slots)) slots(r)[k] = held.includes(k) ? 'Casey' : '';
			Object.assign(r, { standby: '', learning: '', away: away ? ['Casey'] : [] });
			return s;
		};
		const next = at(now);
		const rows = scheduleNotices(side(at(was)), next, TODAY);
		return stillTrue(rows, next.services, 'Casey').map((r) => `${r.title} | ${r.detail}`);
	};

	it('names the job a leader gave them, as any other does', () => {
		expect(reads([[], true], [['tradSound'], true])).toEqual([
			'Sun, Nov 22: you are now on Sound, Traditional | New on your schedule.'
		]);
		expect(reads([[], true], [['tradSound'], true])).toEqual(
			reads([[], false], [['tradSound'], false])
		);
		expect(reads([[], false], [['tradSound'], true])).toEqual([
			'Sun, Nov 22: you are now on Sound, Traditional | New on your schedule.'
		]);
	});

	it('names the job they moved to, and the one they had', () => {
		for (const away of [true, false])
			expect(reads([['tradSound'], away], [['tradPro'], true])).toEqual([
				'Sun, Nov 22 changed: now ProPresenter, Traditional | Was Sound, Traditional.'
			]);
	});

	it('still says marked away when that is the news', () => {
		expect(reads([['tradSound'], false], [[], true])).toEqual([
			'Sun, Nov 22 changed: now marked away | Was Sound, Traditional.'
		]);
		// The day was marked and the job did not move.
		expect(reads([['tradSound'], false], [['tradSound'], true])).toEqual([
			'Sun, Nov 22 changed: now marked away | Was Sound, Traditional.'
		]);
		expect(reads([['tradSound'], true], [['tradSound'], false])).toEqual([
			'Sun, Nov 22 changed: now Sound, Traditional | Was away.'
		]);
		expect(reads([[], false], [[], true])).toEqual([]);
		expect(reads([[], true], [[], false])).toEqual([]);
	});
});

describe('storing', () => {
	let db: ReturnType<typeof memoryD1>;
	beforeEach(() => (db = memoryD1()));
	const stored = async () =>
		(
			await db
				.prepare(`SELECT person, kind, title FROM notifications ORDER BY person`)
				.all<{ person: string; kind: string; title: string }>()
		).results;

	it('writes once, and prunes rows older than 90 days', async () => {
		await db
			.prepare(
				`INSERT INTO notifications (id, person, kind, date, title, created_at)
				 VALUES ('old', 'Pat', 'sunday', '2026-08-01', 'Old', '2026-07-01T00:00:00.000Z')`
			)
			.run();
		await recordScheduleNotices(db, side(base()), swapped(), NOW);
		await recordScheduleNotices(db, side(base()), swapped(), NOW);
		expect((await stored()).map((r) => r.person)).toEqual(['Jordan', 'Pat', 'Robin']);
	});

	it('tells the same change again when another came between: moved, undone, moved after all', async () => {
		const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
		await recordScheduleNotices(db, side(base()), swapped(), NOW);
		await recordScheduleNotices(db, side(swapped()), base(), at(8));
		await recordScheduleNotices(db, side(base()), swapped(), at(60));
		await recordScheduleNotices(db, side(base()), swapped(), at(61));
		expect((await stored()).filter((r) => r.person === 'Pat')).toHaveLength(3);
	});

	it('never throws', async () => {
		const broken = {
			prepare: () => {
				throw new Error('no database');
			}
		} as unknown as D1Database;
		await expect(recordScheduleNotices(broken, side(base()), swapped(), NOW)).resolves.toBe(0);
	});

	it('runs inside the pull: nothing on the first sync, rows on a later change', async () => {
		// Fixture mode (ROTA_SEED): the first pull seeds the hub from fixtures/snapshot.json.
		const env = { DB: db as D1Database, ROTA_SEED: 'fixture' };
		await refreshMirror(env as never);
		expect(await stored()).toEqual([]);
		// Change the hub's own copy, as if a leader had since moved someone.
		const future = (
			await db
				.prepare(
					`SELECT s.service_id AS id FROM av_sundays s JOIN assignments a ON a.service_id = s.service_id
					 WHERE a.slot = 'tradSound' AND a.person = 'Pat' ORDER BY s.date DESC LIMIT 1`
				)
				.first<{ id: string }>()
		)?.id;
		expect(future! >= new Date().toISOString().slice(0, 10)).toBe(true);
		await db
			.prepare(`UPDATE assignments SET person = '' WHERE service_id = ? AND slot = 'tradSound'`)
			.bind(future)
			.run();
		await refreshMirror(env as never, { force: true });
		const rows = await stored();
		expect(rows.map((r) => r.person)).toEqual(['Pat']);
		const mine = await forYou(db, {
			rota: 'Pat',
			roles: ['volunteer'],
			today: TODAY,
			now: new Date().toISOString()
		});
		expect(mine.items.filter((i) => i.kind === 'sunday')).toHaveLength(1);
		const others = await forYou(db, {
			rota: 'Jordan',
			roles: ['volunteer'],
			today: TODAY,
			now: new Date().toISOString()
		});
		expect(others.items.filter((i) => i.kind === 'sunday')).toHaveLength(0);
	});
});

describe('new service words per team', () => {
	it('swaps only the AV open-jobs line, and only for a Creative-only reader', () => {
		expect(noticeDetailFor(NEW_SERVICE_AV, 'av')).toBe(NEW_SERVICE_AV);
		expect(noticeDetailFor(NEW_SERVICE_AV, 'creative')).toBe(NEW_SERVICE_CREATIVE);
		expect(noticeDetailFor('Sun 6 Dec.', 'creative')).toBe('Sun 6 Dec.');
	});

	it('gives For you the Creative words for Creative, not AV or a leader', async () => {
		const db = memoryD1();
		await db
			.prepare(
				`INSERT INTO notifications (id, person, kind, date, title, detail, created_at)
				 VALUES ('s1', '*', 'service', '2099-01-01', 'New special service', ?, '2026-12-01T00:00:00.000Z')`
			)
			.bind(NEW_SERVICE_AV)
			.run();
		const detail = async (roles: string[]) =>
			(
				await forYou(db, {
					rota: 'Casey',
					roles: roles as never,
					today: TODAY,
					now: new Date().toISOString()
				})
			).items.find((i) => i.kind === 'service')?.detail;
		expect(await detail(['volunteer', 'creative:member'])).toBe(NEW_SERVICE_CREATIVE);
		expect(await detail(['volunteer', 'av:member', 'creative:member'])).toBe(NEW_SERVICE_AV);
		expect(await detail(['coordinator', 'creative:member'])).toBe(NEW_SERVICE_AV);
		expect(await detail(['volunteer'])).toBe(NEW_SERVICE_AV);
	});
});
