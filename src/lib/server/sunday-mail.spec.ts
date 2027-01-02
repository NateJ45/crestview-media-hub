// Rota change and cover emails: off does nothing, each goes once, settings and quiet hours hold,
// the daily cap is shared with phone notifications, and nobody else is ever named. Placeholders.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { SERVICE_SLOT_KEYS, type Person, type Snapshot } from '../rota-types';
import { signAskToken, verifyAskToken } from './ask-link';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { setStopped } from './mail-optout';
import { runSundayMail, type SundayMailEnv } from './sunday-mail';

const ENV = {
	MAIL_ROTA: 'on',
	MAIL_COVER: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as SundayMailEnv;
// 10 am at the church.
const NOW = new Date('2027-03-01T15:00:00Z');
const EARLIER = '2027-03-01T14:00:00.000Z';
const SLOT = SERVICE_SLOT_KEYS[0];

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		to: string[];
		subject: string;
		text: string;
	}[];
const run = (env = ENV, now = NOW) =>
	runSundayMail(db, env, now, { fetch: fetcher as unknown as typeof fetch });

const person = (rota: string): Person => ({
	...(structuredClone((fixture as unknown as Snapshot).people[0]) as Person),
	rota,
	full: `${rota} Example`,
	email: `${rota.toLowerCase()}@example.org`,
	guardian: ''
});

const change = (who: string, at = EARLIER) =>
	db.raw
		.prepare(
			`INSERT INTO notifications (id, person, kind, date, ref, title, detail, created_at)
			 VALUES (?, ?, 'sunday', '2027-03-07', 'r', 'You are on Sound', '', ?)`
		)
		.run(`${who}-${at}`, who, at);
const ask = (id = 'ask-1') =>
	db.raw
		.prepare(
			`INSERT INTO slot_requests (id, service_id, slot, asked, asked_by, asked_at, expires_at)
			 VALUES (?, '2027-03-07', ?, 'Sam', 'Pat', ?, '2027-03-03T14:00:00.000Z')`
		)
		.run(id, SERVICE_SLOT_KEYS[1], EARLIER);

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [person('Sam'), person('Pat'), person('Jordan')];
	snap.services = [{ ...snap.services[0], id: '2027-03-07', date: '2027-03-07', away: [] }];
	snap.services[0].slots = {
		...snap.services[0].slots,
		...Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [k, ''])),
		[SLOT]: 'Jordan',
		photo: '',
		video: ''
	};
	await upsertSnapshot(db, snap);
});

describe('rota change emails', () => {
	it('is silent while off, then goes once to the person it is about', async () => {
		change('Sam');
		expect(await run({ ...ENV, MAIL_ROTA: 'yes', MAIL_COVER: '' })).toBe(0);
		expect(await run()).toBe(1);
		expect(await run()).toBe(0);
		expect(sent().map((m) => m.to)).toEqual([['sam@example.org']]);
		expect(sent()[0].text).toContain('/my/settings#email');
	});
	it('says nothing to someone taken off the rota', async () => {
		db.raw.prepare(`UPDATE people SET status = 'Not on rota' WHERE rota = 'Sam'`).run();
		change('Sam');
		expect(await run()).toBe(0);
	});
	it('waits while the Sunday is still being edited, and never replays old changes', async () => {
		change('Sam', '2027-03-01T14:55:00.000Z');
		change('Pat', '2027-02-27T10:00:00.000Z');
		expect(await run()).toBe(0);
	});
	it('never says a place is yours once it has gone, or that it has gone while it is yours', async () => {
		const row = (who: string, ref: string, title: string, at = EARLIER) =>
			db.raw
				.prepare(
					`INSERT INTO notifications (id, person, kind, date, ref, title, detail, created_at)
					 VALUES (?, ?, 'sunday', '2027-03-07', ?, ?, '', ?)`
				)
				.run(`${who}-${ref}-${at}`, who, ref, title, at);
		// The service was deleted, and Pat's place was cleared: neither has any news left.
		row('Sam', 'gone', 'Sun 7 Mar: you are now on Sound, Temporary check');
		row('Pat', '2027-03-07', 'Sun 7 Mar: you are now on Sound, Traditional');
		expect(await run()).toBe(0);
		// Jordan was taken off and put back: only the last word goes, with the job held now.
		row('Jordan', '2027-03-07', 'Sun 7 Mar: you are off the schedule');
		row('Jordan', '2027-03-07', 'Sun 7 Mar: you are now on Slides', '2027-03-01T14:10:00.000Z');
		expect(await run()).toBe(1);
		const [m] = sent();
		expect(m.text).not.toMatch(/off the schedule|no job|Slides/);
		expect(m.text).toContain('you are now on ');
	});
	// "rota" is how the same line was stored before 2027-01-02.
	it.each(['schedule', 'rota'])('still tells someone they are off (the %s)', async (word) => {
		const title = `Sun 7 Mar: you are off the ${word}`;
		db.raw
			.prepare(
				`INSERT INTO notifications (id, person, kind, date, ref, title, detail, created_at)
				 VALUES ('off', 'Sam', 'sunday', '2027-03-07', '2027-03-07', ?, 'Was Sound.', ?)`
			)
			.run(title, EARLIER);
		expect(await run()).toBe(1);
		expect(sent()[0].text).toContain(`you are off the ${word}`);
	});
	it('holds in quiet hours and respects Off', async () => {
		change('Sam');
		expect(await run(ENV, new Date('2027-03-02T03:00:00Z'))).toBe(0);
		await setStopped(db, 'Sam', 'rota', true);
		expect(await run()).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
	});
	it('shares the daily cap with phone notifications: the rest waits for the weekly email', async () => {
		for (let i = 0; i < 4; i++)
			db.raw
				.prepare(`INSERT INTO push_sends (id, person, day, sent_at) VALUES (?, 'Sam', ?, ?)`)
				.run(`p${i}`, '2027-03-01', EARLIER);
		change('Sam');
		expect(await run()).toBe(0);
		const rows = db.raw.prepare(`SELECT state FROM member_mail`).all();
		expect(rows).toEqual([{ state: 'digest' }]);
	});
});

describe('cover emails', () => {
	it('asks once, with a signed Yes and No, naming nobody else, even when rota mail is off', async () => {
		await setStopped(db, 'Sam', 'rota', true);
		ask();
		expect(await run()).toBe(1);
		expect(await run()).toBe(0);
		const [m] = sent();
		expect(m.text).toContain('?a=yes');
		expect(m.text).toContain('?a=no');
		expect(m.text).not.toContain('Pat');
		expect(m.text).not.toContain('Jordan');
		const token = /go\/ask\/([\w-]+\.[\w-]+)/.exec(m.text)![1];
		expect(await verifyAskToken(ENV.LINK_SECRET, token)).toBe('ask-1');
		expect(await verifyAskToken('other', token)).toBeNull();
		expect(await verifyAskToken(ENV.LINK_SECRET, await signAskToken('other', 'ask-1'))).toBeNull();
	});
	it('says a declined day is covered without saying who took it', async () => {
		db.raw
			.prepare(
				`INSERT INTO declines (id, service_id, slot, person, at) VALUES ('d1', '2027-03-07', ?, 'Sam', ?)`
			)
			.run(SLOT, EARLIER);
		expect(await run()).toBe(1);
		const [m] = sent();
		expect(m.subject).toContain('your job is covered');
		expect(m.text).not.toContain('Jordan');
	});
	it('a declined job the leaders no longer need is "not needed", never covered', async () => {
		db.raw.prepare(`UPDATE services SET trad_sound = '—', cont_sound = '—'`).run();
		const slot = SERVICE_SLOT_KEYS.find((k) => k === 'tradSound')!;
		db.raw
			.prepare(
				`INSERT INTO declines (id, service_id, slot, person, at) VALUES ('d2', '2027-03-07', ?, 'Sam', ?)`
			)
			.run(slot, EARLIER);
		expect(await run()).toBe(1);
		expect(await run()).toBe(0);
		const [m] = sent();
		expect(m.subject).toBe('Sunday, March 7: your job is not needed now');
		expect(m.text).toContain('Sound');
		expect(m.text).toContain('Traditional');
		expect(m.text).not.toMatch(/covered|taken your job|taken care of/);
	});
});
