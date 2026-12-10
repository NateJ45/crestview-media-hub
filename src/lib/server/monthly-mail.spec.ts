// The hub's monthly update: off does nothing, it goes once a month to everyone on the rota (a
// child's to the guardian), a leader can switch it off or move its day, a stop is honoured and
// test mode does not use up the real send. Fake fetch, placeholder names.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { SERVICE_SLOT_KEYS, type Person, type Snapshot } from '../rota-types';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveControl } from './email-controls';
import { setStopped } from './mail-optout';
import { runMonthlyMail, type MonthlyMailEnv } from './monthly-mail';

const ENV = {
	MAIL_FRIDAY: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as MonthlyMailEnv;

// 2027-03-01 is a Monday; 15:00 UTC is 10 am at the church.
const FIRST = new Date('2027-03-01T15:00:00Z');

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;

const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		to: string[];
		subject: string;
		html: string;
		tags: { name: string; value: string }[];
	}[];
const run = (env = ENV, now = FIRST) =>
	runMonthlyMail(db, env, now, { fetch: fetcher as unknown as typeof fetch });

const person = (rota: string, extra: Partial<Person> = {}): Person => ({
	...(structuredClone((fixture as unknown as Snapshot).people[0]) as Person),
	rota,
	full: `${rota} Example`,
	email: `${rota.toLowerCase()}@example.org`,
	guardian: '',
	...extra
});

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [
		person('Sam'),
		person('Alex', { email: '', guardian: 'Jordan' }),
		person('Jordan'),
		person('Pat', { status: 'Paused' })
	];
	snap.services = [{ ...snap.services[0], id: '2027-03-07', date: '2027-03-07', away: [] }];
	snap.services[0].slots = {
		...snap.services[0].slots,
		...Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [k, ''])),
		[SERVICE_SLOT_KEYS[0]]: 'Sam',
		photo: '',
		video: ''
	};
	await upsertSnapshot(db, snap);
});

describe('the monthly update', () => {
	it('does nothing unless switched on with the mail service, on its day', async () => {
		expect(await run({ ...ENV, MAIL_FRIDAY: 'yes' })).toBe(0);
		expect(await run({ ...ENV, MAIL_API_KEY: '' })).toBe(0);
		expect(await run({ ...ENV, LINK_SECRET: '' })).toBe(0);
		expect(await run(ENV, new Date('2027-03-02T15:00:00Z'))).toBe(0);
		expect(await run(ENV, new Date('2027-03-01T13:00:00Z'))).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('goes once a month to everyone on the rota, a child at the guardian address', async () => {
		expect(await run()).toBe(3);
		expect(await run()).toBe(0);
		const mails = sent();
		expect(mails.map((m) => m.to[0]).sort()).toEqual([
			'jordan@example.org',
			'jordan@example.org',
			'sam@example.org'
		]);
		expect(mails.some((m) => m.subject.startsWith('For Alex: '))).toBe(true);
		expect(mails.every((m) => m.subject.includes('March'))).toBe(true);
		expect(mails[0].tags).toEqual([{ name: 'kind', value: 'monthly' }]);
		const history = await db.prepare(`SELECT kind, people, built FROM email_sends`).all();
		expect(history.results).toEqual([{ kind: 'monthly', people: 3, built: 3 }]);
	});

	it('follows the leaders: off sends nothing, a moved day waits for it', async () => {
		await saveControl(db, 'monthly', { enabled: false, day: 1, hour: 9 });
		expect(await run()).toBe(0);
		await saveControl(db, 'monthly', { enabled: true, day: 3, hour: 9 });
		expect(await run()).toBe(0);
		expect(await run(ENV, new Date('2027-03-03T15:00:00Z'))).toBe(3);
	});

	it('skips someone who stopped "The week ahead"', async () => {
		await setStopped(db, 'Sam', 'week', true);
		expect(await run()).toBe(2);
		expect(sent().some((m) => m.to[0] === 'sam@example.org')).toBe(false);
	});

	it('test mode goes to the test address and leaves the real send to come', async () => {
		expect(await run({ ...ENV, MAIL_TEST_TO: 'test@example.org' })).toBe(3);
		expect(sent().every((m) => m.to[0] === 'test@example.org')).toBe(true);
		expect(await run()).toBe(3);
	});
});
