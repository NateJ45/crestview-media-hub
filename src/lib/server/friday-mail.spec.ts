// The hub's Friday reminder: off does nothing, it goes once to job holders only, a child's goes
// to the guardian, test mode does not use up the real send. Fake fetch, placeholder names.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { SERVICE_SLOT_KEYS, type Person, type Snapshot } from '../rota-types';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { runFridayMail, type FridayMailEnv } from './friday-mail';
import { setStopped, verifyStopToken } from './mail-optout';

const ENV = {
	MAIL_FRIDAY: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as FridayMailEnv;

// 2027-03-05 is a Friday; 15:00 UTC is 10 am at the church.
const FRI = new Date('2027-03-05T15:00:00Z');

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;

const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		to: string[];
		subject: string;
		text: string;
		html: string;
	}[];
const run = (env = ENV, now = FRI) =>
	runFridayMail(db, env, now, { fetch: fetcher as unknown as typeof fetch });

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
		person('Jordan')
	];
	snap.services = [{ ...snap.services[0], id: '2027-03-07', date: '2027-03-07', away: [] }];
	snap.services[0].slots = {
		...snap.services[0].slots,
		...Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [k, ''])),
		[SERVICE_SLOT_KEYS[0]]: 'Sam',
		[SERVICE_SLOT_KEYS[1]]: 'Alex',
		photo: '',
		video: ''
	};
	snap.services[0].standby = 'Jordan';
	await upsertSnapshot(db, snap);
});

describe('the Friday reminder', () => {
	it('does nothing unless switched on with the mail service, on a Friday', async () => {
		expect(await run({ ...ENV, MAIL_FRIDAY: 'yes' })).toBe(0);
		expect(await run({ ...ENV, MAIL_API_KEY: '' })).toBe(0);
		expect(await run({ ...ENV, LINK_SECRET: '' })).toBe(0);
		expect(await run(ENV, new Date('2027-03-04T15:00:00Z'))).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('goes once to job holders, a child at the guardian address', async () => {
		expect(await run()).toBe(2);
		expect(await run()).toBe(0);
		const mails = sent();
		expect(mails.map((m) => m.to[0]).sort()).toEqual(['jordan@example.org', 'sam@example.org']);
		const child = mails.find((m) => m.to[0] === 'jordan@example.org')!;
		expect(child.subject.startsWith('For Alex: ')).toBe(true);
		expect(child.html).toContain('This email is for Alex.');
		expect(child.text).toContain('https://hub.example.org/go/');
	});

	it('carries a stop link, a calendar file and the hero, and skips someone who stopped it', async () => {
		await setStopped(db, 'Alex', 'sunday', true);
		expect(await run()).toBe(1);
		const [m] = sent() as unknown as {
			to: string[];
			html: string;
			headers: Record<string, string>;
			attachments: { filename: string; content: string }[];
			tags: { name: string; value: string }[];
		}[];
		expect(m.to[0]).toBe('sam@example.org');
		const stop = /<(https:\/\/hub\.example\.org\/go\/stop\/[^>]+)>/.exec(
			m.headers['List-Unsubscribe']
		)![1];
		expect(await verifyStopToken(ENV.LINK_SECRET, stop.split('/go/stop/')[1])).toEqual({
			person: 'sam',
			kind: 'sunday'
		});
		expect(m.headers['List-Unsubscribe-Post']).toBeUndefined();
		expect(m.attachments[0].filename).toBe('sunday.ics');
		expect(atob(m.attachments[0].content)).toContain('BEGIN:VEVENT');
		expect(m.html).toContain('https://hub.example.org/photos/2-sound-desk-worship-leader-1200.jpg');
		expect(m.tags).toEqual([{ name: 'kind', value: 'friday' }]);
		// Starting again reaches them on the next run.
		await setStopped(db, 'Alex', 'sunday', false);
		expect(await run()).toBe(1);
	});

	it('test mode goes to the test address and leaves the real send to come', async () => {
		expect(await run({ ...ENV, MAIL_TEST_TO: 'test@example.org' })).toBe(2);
		expect(sent().every((m) => m.to[0] === 'test@example.org')).toBe(true);
		expect(await run()).toBe(2);
	});
});
