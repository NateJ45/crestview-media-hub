// Gear, shoot, event and welcome emails. Placeholder names, fake fetch.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot } from '../rota-types';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { runPlacesMail, type PlacesEnv } from './places-mail';

const BASE = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as PlacesEnv;
// Wednesday 3 March 2027, 10 am at the church.
const WED = new Date('2027-03-03T15:00:00Z');

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		to: string[];
		subject: string;
		text: string;
	}[];
const run = (env: Partial<PlacesEnv>) =>
	runPlacesMail(db, { ...BASE, ...env }, WED, { fetch: fetcher as unknown as typeof fetch });

const person = (rota: string): Person => ({
	...(structuredClone((fixture as unknown as Snapshot).people[0]) as Person),
	rota,
	full: `${rota} Example`,
	email: `${rota.toLowerCase()}@example.org`,
	status: 'On rota',
	guardian: ''
});

const snapshot = async (names: string[]) => {
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = names.map(person);
	await upsertSnapshot(db, snap);
};

const gear = async () => {
	await db
		.prepare(
			`INSERT INTO gear (id, name, kind, created_by, created_at, updated_by, updated_at)
			 VALUES ('g1', 'Placeholder camera', 'camera', 'Pat', ?1, 'Pat', ?1)`
		)
		.bind(WED.toISOString())
		.run();
};

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	await snapshot(['Sam', 'Pat']);
});

describe('places mail', () => {
	it('does nothing with every switch off', async () => {
		expect(await run({})).toBe(0);
		expect(sent()).toHaveLength(0);
	});

	it('welcomes only people who join after the first run, once', async () => {
		expect(await run({ MAIL_WELCOME: 'on' })).toBe(0);
		await snapshot(['Sam', 'Pat', 'Jordan']);
		expect(await run({ MAIL_WELCOME: 'on' })).toBe(1);
		expect(sent()[0].to).toEqual(['jordan@example.org']);
		expect(await run({ MAIL_WELCOME: 'on' })).toBe(0);
	});

	it('in test mode never greets people already there', async () => {
		const test = { MAIL_WELCOME: 'on', MAIL_TEST_TO: 'tester@example.org' };
		await run(test);
		expect(await run(test)).toBe(0);
	});

	it('tells the borrower about kit due and the reporter about a fix, never who fixed it', async () => {
		await gear();
		const at = WED.toISOString();
		await db
			.prepare(
				`INSERT INTO gear_loans (id, gear_id, person, taken_at, due_on)
				 VALUES ('l1', 'g1', 'Sam', ?, '2027-03-04')`
			)
			.bind(at)
			.run();
		await db
			.prepare(
				`INSERT INTO faults (id, gear_id, what, happened_at, stopping, person, state, created_at, updated_at, updated_by)
				 VALUES ('f1', 'g1', 'placeholder', ?1, 0, 'Sam', 'fixed', ?1, ?1, 'Pat')`
			)
			.bind(at)
			.run();
		expect(await run({ MAIL_GEAR: 'on' })).toBe(2);
		expect(sent().map((m) => m.subject)).toEqual([
			'Fixed: Placeholder camera',
			'Placeholder camera is due back tomorrow'
		]);
		expect(sent().some((m) => m.text.includes('Pat'))).toBe(false);
		expect(await run({ MAIL_GEAR: 'on' })).toBe(0);
	});
});
