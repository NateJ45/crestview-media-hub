// Many weeks' dates across (docs/REFERENCE.md "Many weeks"): every column by rota row and service, the
// same people, marks and orders as the service page shows the same viewer, nothing a viewer may not
// see, and no read for each date. Over the real migrations (node:sqlite). Placeholder names only.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env: {}
	};
});
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { serviceKey } from '#lib/band.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { cellsOf, rowsOf, type WeekDate } from '#lib/many-weeks.js';
import type { Snapshot } from '#lib/rota-types.js';
import { saveAwayDays } from './away-month';
import { ensureBandServices, setBandMember, setBandSlot } from './band-rota';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import { startServiceOrder, shareServiceOrder } from './service-orders';
import { openJobsFor } from './slot-offers';
import { leadOn, loadServicePage } from './service-page/index';
import type { ServiceViewer } from './service-page/context';
import { loadWeeks } from './weeks-grid';

const TODAY = '2026-11-30';
const NOW = new Date('2026-11-30T15:00:00.000Z');
const EVE = '2026-12-24';
const WHY = 'Placeholder reason';
let db: ReturnType<typeof memoryD1>;

const as = (roles: string[], rota: string, person = rota): ServiceViewer => ({
	roles: roles as AnyRole[],
	rota,
	person,
	acting: false
});
const admin = as(['admin'], 'Pat');
const volunteer = as(['volunteer'], 'Lee');
const bandGuest = as(['guest', 'worship:member'], '', 'guest:g1');
const pastor = as(['guest', 'pastor'], '', 'guest:p1');

const all = { from: TODAY, to: '2027-12-31' };
const on = (dates: WeekDate[], date: string) => dates.find((d) => d.date === date)!;
const song = (title: string) => ({
	id: `i-${title.toLowerCase().replace(/\W+/g, '-')}`,
	section: 'Service',
	kind: 'song',
	title
});

async function order(serviceId: string, service: string, title: string, share: boolean) {
	const saved = await startServiceOrder(db, {
		serviceId,
		service,
		items: [song(title)],
		source: 'usual',
		by: 'Pat'
	});
	if (!saved.ok) throw new Error(saved.problem);
	if (share) await shareServiceOrder(db, { serviceId, service, expectedVersion: 1, by: 'Pat' });
}

beforeEach(async () => {
	db = memoryD1();
	const s = structuredClone(fixture) as Snapshot;
	s.services.find((x) => x.id === '2026-12-06')!.slots.contSound = 'Jordan Rivera';
	s.people.push({ ...s.people[0], rota: 'Jordan Rivera', full: 'Jordan Rivera' });
	await seedRota(db, s);
});

describe('the columns', () => {
	it('gives two special services on one date a column each, with their own people', async () => {
		const { dates } = await loadWeeks(db, admin, all, TODAY);
		const eve = on(dates, EVE);
		expect(eve.services.map((s) => [s.id, s.time])).toEqual([
			['2026-12-24:special', '5:00 pm'],
			['2026-12-24#2:special', '11:00 pm']
		]);
		const page = await loadServicePage(db, admin, EVE, TODAY);
		for (const b of page.people!.services) {
			const col = eve.services.find((s) => s.id === b.id)!;
			expect(col.teams.flatMap((t) => t.seats)).toEqual(b.cards.flatMap((c) => c.seats));
		}
		const sound = cellsOf(eve, 'av', 'Sound');
		expect(new Set(sound.map((c) => c.service.id)).size).toBe(2);
	});

	it('puts the earliest first by that date’s own times', async () => {
		const { dates } = await loadWeeks(db, admin, { from: '2026-11-22', to: '2026-12-06' }, TODAY);
		// The times swap on 29 November: 9:30 and 11:00 before it, 9:00 and 11:00 from it.
		expect(on(dates, '2026-11-22').services.map((s) => s.service)).toEqual([
			'Traditional',
			'Contemporary'
		]);
		expect(on(dates, '2026-12-06').services.map((s) => s.service)).toEqual([
			'Contemporary',
			'Traditional'
		]);
	});

	it('spans a whole-day job over the day’s services, and shows past days with nothing needed', async () => {
		const { dates } = await loadWeeks(db, admin, { from: '2026-11-22', to: '2026-12-06' }, TODAY);
		const photo = rowsOf(dates)
			.find((t) => t.team === 'creative')!
			.jobs.find((j) => /photo/i.test(j))!;
		expect(cellsOf(on(dates, '2026-12-06'), 'creative', photo).map((c) => c.span)).toEqual([2]);
		const was = on(dates, '2026-11-22');
		expect(was.past).toBe(true);
		expect(was.services.every((s) => s.open === 0)).toBe(true);
	});

	it('adds more dates either side and says when there are none', async () => {
		const first = await loadWeeks(db, admin, { from: '2026-12-13' }, TODAY);
		expect(first.dates[0].date).toBe('2026-12-13');
		expect(first.earlier).toBe(true);
		expect(first.later).toBe(false);
		const before = await loadWeeks(db, admin, { before: '2026-12-13' }, TODAY);
		expect(before.dates.at(-1)!.date).toBe('2026-12-06');
		expect(before.earlier).toBe(false);
		const none = await loadWeeks(db, admin, { after: '2030-01-01' }, TODAY);
		expect(none).toMatchObject({ dates: [], later: false });
	});
});

describe('the order', () => {
	it('shows each service its own shared order, and a draft only to someone who plans orders', async () => {
		await order(EVE, 'special', 'First Candle', true);
		await order('2026-12-24#2', 'special', 'Late Draft', false);
		const plan = on((await loadWeeks(db, admin, all, TODAY)).dates, EVE).services;
		expect(plan.map((s) => [s.order.from, s.order.items[0]?.title])).toEqual([
			['shown', 'First Candle'],
			['draft', 'Late Draft']
		]);
		for (const who of [volunteer, bandGuest, pastor]) {
			const seen = await loadWeeks(db, who, all, TODAY);
			expect(JSON.stringify(seen)).not.toContain('Late Draft');
			expect(on(seen.dates, EVE).services.map((s) => s.order.from)).toEqual(['shown', 'none']);
		}
	});

	it('falls back to the usual order on a Sunday nobody has planned', async () => {
		const { dates } = await loadWeeks(db, volunteer, all, TODAY);
		expect(on(dates, '2026-12-13').services.map((s) => s.order.from)).toEqual(['usual', 'usual']);
	});
});

describe('what a viewer may not see', () => {
	beforeEach(async () => {
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		await setBandMember(db, { rota: 'Sam', on: true, expected: false, by: 'Pat' });
		await ensureBandServices(db, TODAY, '2027-01-03', 'Pat');
		const key = serviceKey('2026-12-06', 'cont');
		await setBandSlot(db, {
			serviceKey: key,
			positionId: 'drums',
			seat: 1,
			person: 'Sam',
			expected: '',
			by: 'Pat'
		});
		db.raw
			.prepare(
				`INSERT INTO band_declines (service_key, rota, position_id, seat, declined_at) VALUES (?, 'Sam', 'drums', 1, '2026-12-02T00:00:00Z')`
			)
			.run(key);
		// Sam is away on the 6th and shares why; Sam is not away on any other date here.
		await saveAwayDays(
			{ db, sheet: { DB: db } },
			'Sam',
			{ add: ['2026-12-06'], back: [], reason: WHY, leadersSee: true },
			{ today: TODAY, now: NOW }
		);
	});

	for (const [who, viewer] of Object.entries({ volunteer, bandGuest, pastor }))
		it(`gives ${who} no last name, no reason, no one who said no, and nothing to fill`, async () => {
			const data = await loadWeeks(db, viewer, all, TODAY);
			const text = JSON.stringify(data);
			expect(text).not.toMatch(/Rivera|@/);
			expect(text).not.toContain(WHY);
			expect(text).toContain('Jordan');
			expect(data.leads).toEqual([]);
			const day = on(data.dates, '2026-12-06');
			expect(JSON.stringify(day.services)).not.toMatch(/\bSam\b/);
			if (who === 'pastor') expect(day.away).toBe('Sam');
			else expect(data.dates.every((d) => d.away === '')).toBe(true);
			expect(await leadOn(db, viewer, '2026-12-06', TODAY)).toBeNull();
		});

	it('gives a leader the reason on its own date and on no other', async () => {
		const { dates } = await loadWeeks(db, admin, all, TODAY);
		expect(on(dates, '2026-12-06').away).toContain(WHY);
		for (const d of dates.filter((x) => x.date !== '2026-12-06'))
			expect(JSON.stringify(d)).not.toContain(WHY);
	});

	it('gives a leader the same places to fill as the service page, and none on a past date', async () => {
		const part = await leadOn(db, admin, '2026-12-06', TODAY);
		const page = await loadServicePage(db, admin, '2026-12-06', TODAY);
		expect(Object.keys(part!.seats)).toEqual(Object.keys((await page.lead)!.seats));
		expect(await leadOn(db, admin, '2026-11-22', TODAY)).toBeNull();
	});
});

describe('the places somebody may take themselves', () => {
	it('are the ones My Schedule offers them, for the days shown', async () => {
		const first = (fixture as Snapshot).people.map((p) => p.rota);
		const offered = await Promise.all(first.map((rota) => openJobsFor(db, rota, TODAY)));
		const who = first[offered.findIndex((jobs) => new Set(jobs.map((j) => j.date)).size > 1)];
		const jobs = offered[first.indexOf(who)];
		const wide = await loadWeeks(db, as(['volunteer'], who), all, TODAY);
		expect(wide.offers).toEqual(jobs);
		const day = jobs[0].date;
		const one = await loadWeeks(db, as(['volunteer'], who), { from: day, to: day }, TODAY);
		expect(one.offers).toEqual(jobs.filter((j) => j.date === day));
		// Each is a gap of the grid: pressing that gap finds it.
		for (const j of one.offers!) {
			const s = on(one.dates, j.date).services.filter((x) => x.rowId === j.serviceId);
			const seats = s.flatMap((x) => x.teams.flatMap((t) => t.seats));
			expect(seats.find((x) => x.key === j.slot)?.mark).toBe('open');
		}
		// A guardian looking at their hub, and whoever fills both rotas anyway, is offered nothing.
		const child = { ...as(['volunteer'], who), acting: true };
		expect((await loadWeeks(db, child, all, TODAY)).offers).toEqual([]);
		expect((await loadWeeks(db, as(['admin'], who), all, TODAY)).offers).toEqual([]);
	});
});

describe('the band’s places', () => {
	const made = () =>
		(db.raw.prepare(`SELECT COUNT(*) AS n FROM band_services`).get() as { n: number }).n;
	it('are made by a band leader’s look, as on the band desk, and by nobody else’s', async () => {
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		await loadWeeks(db, volunteer, all, TODAY);
		expect(made()).toBe(0);
		await loadWeeks(db, admin, all, TODAY);
		expect(made()).toBeGreaterThan(0);
	});
});

describe('the reads', () => {
	it('are as many for one date as for all of them', async () => {
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		// The band's places are made once, at the first look.
		await loadWeeks(db, admin, all, TODAY);
		const count = async (from: string, to: string) => {
			let n = 0;
			const counted = new Proxy(db, {
				get(t, k) {
					if (k === 'prepare')
						return (sql: string) => {
							n++;
							return t.prepare(sql);
						};
					const v = Reflect.get(t, k);
					return typeof v === 'function' ? v.bind(t) : v;
				}
			});
			const { dates } = await loadWeeks(counted as never, admin, { from, to }, TODAY);
			return { n, days: dates.length };
		};
		const one = await count('2026-12-06', '2026-12-06');
		const many = await count('2026-12-06', '2027-12-31');
		expect(one.days).toBe(1);
		expect(many.days).toBeGreaterThan(4);
		expect(many.n).toBe(one.n);
	});
});

describe('the rows', () => {
	const seat = (job: string) => ({ job, key: `x:${job}` });
	const on = (date: string, ...services: string[][]) =>
		({
			date,
			services: services.map((jobs, i) => ({
				id: `${date}:${i}`,
				teams: [{ team: 'av', label: 'AV Team', yours: false, seats: jobs.map(seat) }]
			}))
		}) as unknown as WeekDate;

	it('keep the fullest service’s order, whichever dates are loaded', () => {
		const full = on('2027-01-03', ['Sound', 'ProPresenter'], ['Stream', 'Sound', 'ProPresenter']);
		const short = on('2026-12-27', ['Sound', 'ProPresenter']);
		const jobs = ['Stream', 'Sound', 'ProPresenter'];
		expect(rowsOf([full])[0].jobs).toEqual(jobs);
		expect(rowsOf([short, full])[0].jobs).toEqual(jobs);
	});
});
