// A regular service on a weekday (docs/TEAMS-AS-DATA-AUDIT.md slice 12): "Every Wednesday" is a
// repeating service added on Rota setup. This follows one the whole way: its dates, a person on it,
// someone away, the calendar and the reminder email. Placeholder names; the mail sender is a fake.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { setCatalog } from '#lib/catalog.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { isAway } from '#lib/slot-warnings.js';
import { loadAwayMonth } from './away-month';
import { buildFeed } from './calendar-feed';
import { loadCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { getMeta, listPeople, servicesInRange } from './db';
import { seedRota } from './rota-seed.testutil';
import { callAction } from './sheet';
import { refreshMirror } from './sync';
import { runWeekMail, type WeekMailEnv } from './week-mail';

/** A Tuesday; the service's first date is the Wednesday of the week after next. */
const NOW = new Date('2026-12-15T15:00:00Z');
const TODAY = '2026-12-15';
const FIRST = '2027-01-06';
const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

let db: ReturnType<typeof memoryD1>;
let sam: string;
const act = (a: Action) => callAction({ DB: db } as never, a);
const mirror = () => refreshMirror({ DB: db }, { force: true, who: 'test' });
const rows = () => servicesInRange(db, TODAY, '2027-12-31');
/** Their own month of days away. */
const ownMonth = () =>
	loadAwayMonth(db, {
		person: sam,
		onRota: true,
		band: false,
		today: TODAY,
		action: '',
		now: NOW
	});
const midweek = async () => (await rows()).filter((r) => r.note.startsWith('Midweek'));

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await loadCatalog(db);
	sam = (await listPeople(db)).find((p) => p.status === 'On rota' && p.email)!.rota;
});
afterEach(() => {
	vi.useRealTimers();
	setCatalog(null);
});

const add = () =>
	act({
		action: 'addRepeat',
		by: 'Pat',
		name: 'Midweek',
		type: 'cont',
		times: '7:00 pm',
		counts: { sound: 1, pro: 1 },
		rule: 'weekly',
		from: FIRST
	});

describe('a service every Wednesday', () => {
	it('has every Wednesday to the end of next year, and no Sunday row changes', async () => {
		await mirror();
		const was = await rows();
		expect(await add()).toMatchObject({ ok: true });
		await mirror();
		const made = await midweek();
		expect(made).toHaveLength(52);
		expect(made[0]).toMatchObject({ date: FIRST, note: 'Midweek, 7:00 pm', special: true });
		expect(made.every((r) => weekday(r.date) === 3)).toBe(true);
		const ids = new Set(made.map((r) => r.id));
		expect((await rows()).filter((r) => !ids.has(r.id))).toEqual(was);
	});

	it('takes a person, shows on their dates and in their calendar', async () => {
		await add();
		const id = FIRST;
		const put = { action: 'setSlot', by: 'Pat', id, slot: 'contSound', expected: '' } as const;
		expect(await act({ ...put, value: sam } as Action)).toMatchObject({ ok: true });
		// Opened before that: refused, so nobody is written over.
		expect(await act({ ...put, value: 'Nobody' } as Action)).toMatchObject({ ok: false });
		await mirror();
		const [first, second] = await midweek();
		expect(first.slots.contSound).toBe(sam);
		expect(second.slots.contSound).toBe('');

		const month = await ownMonth();
		expect(month.busy.find((b) => b.date === FIRST)).toMatchObject({ rowId: first.id });

		const feed = (await buildFeed(db, sam, TODAY, NOW, 'https://hub.example'))!;
		const event = feed.split('BEGIN:VEVENT').find((e) => e.includes('20270106'));
		// Its real start, and the end every service has (75 minutes on).
		expect(event).toContain('DTSTART;TZID=America/New_York:20270106T190000');
		expect(event).toContain('DTEND;TZID=America/New_York:20270106T201500');
		expect(event).toContain('Sound\\, Midweek\\, 7:00 pm');
	});

	it('knows who is away that day, and only that day', async () => {
		await add();
		const away = { action: 'setAway', by: 'Pat', id: FIRST, person: sam, away: true } as const;
		expect(await act(away as Action)).toMatchObject({ ok: true });
		await mirror();
		const [first, second] = await midweek();
		expect(isAway(first, sam)).toBe(true);
		expect(isAway(second, sam)).toBe(false);
		const month = await ownMonth();
		expect(month.items.map((i) => i.days)).toEqual([[FIRST]]);
	});

	it('reminds the people on it two days before, once, and nobody else', async () => {
		await add();
		await act({
			action: 'setSlot',
			by: 'Pat',
			id: FIRST,
			slot: 'contSound',
			value: sam,
			expected: ''
		} as Action);
		await mirror();
		const fetcher = vi.fn(async () => new Response('{"id":"x"}'));
		const env = {
			MAIL_API_KEY: 'test-key-not-real',
			MAIL_FROM: 'Crestview Media <media@example.org>',
			LINK_SECRET: 'test-link-secret-not-real',
			PUBLIC_ORIGIN: 'https://hub.example.org',
			MAIL_SPECIAL: 'on'
		} as WeekMailEnv;
		const at = async (iso: string) => {
			vi.setSystemTime(new Date(iso));
			return runWeekMail(db, env, new Date(iso), { fetch: fetcher as unknown as typeof fetch });
		};
		expect(await at('2027-01-03T15:00:00Z')).toBe(0);
		expect(await at('2027-01-04T15:00:00Z')).toBe(1);
		expect(await at('2027-01-04T15:05:00Z')).toBe(0);
		const mail = JSON.parse(
			(fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body as string
		);
		expect(mail.text).toContain('Midweek');
		expect(mail.subject).toBe('Your jobs this Wednesday, January 6');
		expect(mail.text).toContain("you're on this Wednesday");
		expect(mail.text).toContain('/my/schedule/2027-01-06');
		expect(mail.text.replace('They can try a Sunday', '')).not.toContain('Sunday');
	});
});
