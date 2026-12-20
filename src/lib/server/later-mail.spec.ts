// The leaders' summary and the dated emails. Placeholder names, fake fetch.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { SERVICE_SLOT_KEYS, type Person, type Service, type Snapshot } from '../rota-types';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { runLaterMail, type LaterEnv } from './later-mail';

const BASE = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as LaterEnv;
const at = (day: string) => new Date(`${day}T15:00:00Z`);

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		to: string[];
		subject: string;
		text: string;
	}[];
const run = (env: Partial<LaterEnv>, now: Date) =>
	runLaterMail(db, { ...BASE, ...env }, now, { fetch: fetcher as unknown as typeof fetch });

const person = (rota: string): Person => ({
	...(structuredClone((fixture as unknown as Snapshot).people[0]) as Person),
	rota,
	full: `${rota} Example`,
	email: `${rota.toLowerCase()}@example.org`,
	status: 'On rota',
	creativeRota: false,
	guardian: ''
});

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [person('Sam'), person('Pat')];
	const row: Service = {
		...snap.services[0],
		id: 'r1',
		date: '2027-04-04',
		special: false,
		standby: '',
		learning: ''
	};
	for (const k of SERVICE_SLOT_KEYS) row.slots[k] = '';
	row.slots[SERVICE_SLOT_KEYS[0]] = 'Sam';
	snap.services = [row];
	await upsertSnapshot(db, snap);
});

describe('later mail', () => {
	it('does nothing with every switch off', async () => {
		expect(await run({}, at('2027-03-25'))).toBe(0);
	});

	it('sends only your own dates, once, on the 25th', async () => {
		expect(await run({ MAIL_DATES: 'on' }, at('2027-03-24'))).toBe(0);
		expect(await run({ MAIL_DATES: 'on' }, at('2027-03-25'))).toBe(1);
		expect(sent()[0].to).toEqual(['sam@example.org']);
		expect(sent()[0].text).toContain('April 4');
		expect(await run({ MAIL_DATES: 'on' }, at('2027-03-25'))).toBe(0);
	});

	it('names the service with each job, and the first of the month counts services', async () => {
		await run({ MAIL_DATES: 'on' }, at('2027-03-25'));
		expect(sent()[0].text).toMatch(/April 4.*, (Traditional|Contemporary)/);
	});

	it('thanks people with the number "Your year" shows: today is not served yet', async () => {
		const service = (date: string, o: Partial<Service> = {}) => ({
			...structuredClone((fixture as unknown as Snapshot).services[0]),
			id: date,
			date,
			special: false,
			note: '',
			standby: '',
			learning: '',
			...o
		});
		const snap = structuredClone(fixture) as unknown as Snapshot;
		snap.people = [person('Sam'), person('Pat')];
		const on = (date: string, who: string, o: Partial<Service> = {}) => {
			const row = service(date, o);
			for (const k of SERVICE_SLOT_KEYS) row.slots[k] = '';
			row.slots[SERVICE_SLOT_KEYS[0]] = who;
			return row;
		};
		snap.services = [on('2026-11-29', 'Sam'), on('2026-12-13', 'Sam'), on('2026-12-20', 'Sam')];
		const pat = snap.services[2];
		pat.slots[SERVICE_SLOT_KEYS[1]] = 'Pat';
		await upsertSnapshot(db, snap);
		// 10 am on the day itself, a Sunday both are on.
		expect(await run({ MAIL_YEAR: 'on' }, at('2026-12-20'))).toBe(2);
		const to = (who: string) => sent().find((m) => m.to[0].startsWith(who))!.text;
		expect(to('sam')).toContain('Sundays served: 2');
		expect(to('pat')).toContain('You are serving today.');
		expect(to('pat')).not.toContain('served');
		expect(to('sam')).toContain('/my/story?range=year');
	});

	it('asks for away dates only on the quarter days', async () => {
		expect(await run({ MAIL_AWAY: 'on' }, at('2027-06-02'))).toBe(0);
		expect(await run({ MAIL_AWAY: 'on' }, at('2027-06-01'))).toBe(2);
	});

	it('the leaders summary goes to nobody who is not a leader', async () => {
		expect(await run({ MAIL_LEADERS: 'on' }, at('2027-03-25'))).toBe(0);
	});

	describe('for a Creative person', () => {
		beforeEach(async () => {
			const snap = structuredClone(fixture) as unknown as Snapshot;
			const cam = { ...person('Cam'), status: 'Not on rota', creativeRota: true };
			snap.people = [person('Sam'), cam];
			const row: Service = {
				...snap.services[0],
				id: 'r1',
				date: '2027-04-04',
				special: false,
				standby: '',
				learning: ''
			};
			for (const k of SERVICE_SLOT_KEYS) row.slots[k] = '';
			row.slots.photo = 'Cam';
			row.slots.video = 'Cam';
			snap.services = [row];
			await upsertSnapshot(db, snap);
		});

		it('counts Photo and Video in the next three months', async () => {
			expect(await run({ MAIL_DATES: 'on' }, at('2027-03-25'))).toBe(1);
			expect(sent()[0].to).toEqual(['cam@example.org']);
			expect(sent()[0].text).toContain('April 4');
			expect(sent()[0].text).toMatch(/Photo/);
			expect(sent()[0].text).toMatch(/Video/);
		});

		it('counts Photo and Video Sundays in the year-end thank you', async () => {
			expect(await run({ MAIL_YEAR: 'on' }, at('2027-12-20'))).toBe(1);
			expect(sent().map((m) => m.to[0])).toEqual(['cam@example.org']);
		});
	});
});
