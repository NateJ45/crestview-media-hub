// The Wednesday, special-service and standby emails, and swap news. Placeholder names, fake fetch.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { SERVICE_SLOT_KEYS, type Person, type Service, type Snapshot } from '../rota-types';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { runSundayMail } from './sunday-mail';
import { runWeekMail, type WeekMailEnv } from './week-mail';

const BASE = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as WeekMailEnv;
// 10 am at the church: Wednesday the 3rd and Friday the 5th of March 2027.
const WED = new Date('2027-03-03T15:00:00Z');
const FRI = new Date('2027-03-05T15:00:00Z');

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		to: string[];
		subject: string;
		text: string;
	}[];
const run = (env: Partial<WeekMailEnv>, now: Date) =>
	runWeekMail(db, { ...BASE, ...env }, now, { fetch: fetcher as unknown as typeof fetch });

const person = (rota: string, status = 'On rota'): Person => ({
	...(structuredClone((fixture as unknown as Snapshot).people[0]) as Person),
	rota,
	full: `${rota} Example`,
	email: `${rota.toLowerCase()}@example.org`,
	status,
	creativeRota: false,
	guardian: ''
});

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [person('Sam'), person('Pat'), person('Jordan', 'Off rota')];
	const row = (id: string, date: string, special: boolean): Service => ({
		...snap.services[0],
		id,
		date,
		special,
		away: [],
		standby: '',
		learning: '',
		slots: {
			...snap.services[0].slots,
			...Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [k, ''])),
			[SERVICE_SLOT_KEYS[0]]: 'Sam',
			photo: '',
			video: ''
		}
	});
	snap.services = [row('2027-03-05', '2027-03-05', true), row('2027-03-07', '2027-03-07', false)];
	snap.services[1].standby = 'Pat';
	await upsertSnapshot(db, snap);
});

describe('the Sunday emails', () => {
	it('does nothing while every switch is off', async () => {
		expect(await run({}, WED)).toBe(0);
		expect(await run({}, FRI)).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
	});
	it('sends Wednesday once to everyone on a rota', async () => {
		expect(await run({ MAIL_WEEK: 'on' }, WED)).toBe(2);
		expect(await run({ MAIL_WEEK: 'on' }, WED)).toBe(0);
		expect(
			sent()
				.map((m) => m.to[0])
				.sort()
		).toEqual(['pat@example.org', 'sam@example.org']);
	});
	it('leaves a Creative-only person to the Creative email, and keeps people on both teams', async () => {
		const snap = structuredClone(fixture) as unknown as Snapshot;
		const cam = { ...person('Cam', 'Not on rota'), creativeRota: true };
		const both = { ...person('Bo'), creativeRota: true };
		snap.people = [person('Sam'), cam, both];
		const base = snap.services[0];
		snap.services = [
			{
				...base,
				id: '2027-03-07',
				date: '2027-03-07',
				special: false,
				away: [],
				standby: '',
				learning: '',
				slots: {
					...base.slots,
					...Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [k, ''])),
					[SERVICE_SLOT_KEYS[0]]: 'Sam',
					[SERVICE_SLOT_KEYS[1]]: 'Bo',
					photo: 'Cam',
					video: ''
				}
			}
		];
		await upsertSnapshot(db, snap);
		expect(await run({ MAIL_WEEK: 'on' }, WED)).toBe(2);
		expect(
			sent()
				.map((m) => m.to[0])
				.sort()
		).toEqual(['bo@example.org', 'sam@example.org']);
	});
	it('waits when the sends for the day are used up, spending no try, then sends', async () => {
		const day = new Date().toISOString().slice(0, 10); // the cap counts the real day
		await db.prepare('INSERT INTO mail_sends (day, n) VALUES (?, 90)').bind(day).run();
		expect(await run({ MAIL_WEEK: 'on', DB: db as unknown as D1Database }, WED)).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
		const rows = await db
			.prepare("SELECT state, tries FROM member_mail WHERE kind = 'week'")
			.all<{ state: string; tries: number }>();
		expect(rows.results.length).toBe(2);
		expect(rows.results.every((r) => r.state === 'failed' && r.tries === 0)).toBe(true);
		await db.prepare('UPDATE mail_sends SET n = 0').run();
		expect(await run({ MAIL_WEEK: 'on', DB: db as unknown as D1Database }, WED)).toBe(2);
	});
	it('reminds a special service two days before, job holders only', async () => {
		expect(await run({ MAIL_SPECIAL: 'on' }, WED)).toBe(1);
		expect(sent()[0].to).toEqual(['sam@example.org']);
	});
	it('draws a special service with its own name and time, never a Sunday service', async () => {
		db.raw
			.prepare(
				`UPDATE services SET note = 'Christmas Eve, one service at 5:00 pm' WHERE special = 1`
			)
			.run();
		await run({ MAIL_SPECIAL: 'on' }, WED);
		const { text } = sent()[0];
		expect(text).toContain('Christmas Eve, 5:00 pm');
		expect(text).not.toMatch(/Traditional|Contemporary|this Sunday/);
	});
	it('sends the standby note on Friday with the Friday switch', async () => {
		expect(await run({ MAIL_FRIDAY: 'on' }, FRI)).toBe(1);
		expect(sent()[0].to).toEqual(['pat@example.org']);
		expect(sent()[0].subject).toContain('On standby');
	});
	it('tells the person asked about a swap without naming the asker', async () => {
		db.raw
			.prepare(
				`INSERT INTO swaps (id, person, service_id, slot, asked, created_at, expires_at)
				 VALUES ('w1', 'Sam', '2027-03-07', ?, 'Pat', '2027-03-03T14:00:00.000Z', '2027-03-06T00:00:00.000Z')`
			)
			.run(SERVICE_SLOT_KEYS[0]);
		const env = { ...BASE, MAIL_ROTA: 'on' };
		expect(await runSundayMail(db, env, WED, { fetch: fetcher as unknown as typeof fetch })).toBe(
			1
		);
		expect(sent()[0].to).toEqual(['pat@example.org']);
		expect(sent()[0].text).not.toContain('Sam');
	});
});
