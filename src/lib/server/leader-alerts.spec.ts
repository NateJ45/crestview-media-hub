// Leader alerts, the extra addresses and Roster D. Placeholder names, fake fetch, no real Sheet.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot } from '../rota-types';
import { listPeople, upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { cantAlert, formAlert, sendLeaderAlert, type AlertEnv } from './leader-alerts';
import { listExtra, saveExtra } from './mail-extra';

const ENV = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	MAIL_ALERTS: 'on',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as AlertEnv;
const alert = cantAlert({ date: '2027-03-07', special: false, note: '' }, [
	{ role: 'Sound', service: 'Traditional' }
]);

let db: ReturnType<typeof memoryD1>;
const calls = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String(c[0]));

beforeEach(async () => {
	db = memoryD1();
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [
		{ ...snap.people[0], rota: 'Sam', email: 'sam@example.org', getsRota: false } as Person,
		{ ...snap.people[0], rota: 'Pat', email: 'pat@example.org', getsRota: true } as Person
	];
	snap.setup = { ...snap.setup, coordinators: 'Sam' };
	await upsertSnapshot(db, snap);
});

describe('leader alerts', () => {
	it('sends one email to each leader through the hub sender', async () => {
		const f = vi.fn(async () => new Response('{"id":"x"}'));
		await sendLeaderAlert(db, ENV, alert, { fetch: f as unknown as typeof fetch });
		expect(calls(f)).toEqual(['https://api.resend.com/emails']);
	});
	it('does nothing while MAIL_ALERTS is off, and never throws when the send fails', async () => {
		const f = vi.fn();
		await sendLeaderAlert(db, { ...ENV, MAIL_ALERTS: undefined }, alert, {
			fetch: f as unknown as typeof fetch
		});
		expect(f).not.toHaveBeenCalled();
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const bad = vi.fn(async () => new Response('no', { status: 500 }));
		await expect(
			sendLeaderAlert(db, ENV, alert, { fetch: bad as unknown as typeof fetch })
		).resolves.toBeUndefined();
	});
	it('carries the words typed with "I can\'t make it", in the same one email', async () => {
		const f = vi.fn(async (_url: string, _init: RequestInit) => new Response('{"id":"x"}'));
		const row = { date: '2027-03-07', special: false, note: '' };
		const jobs = [{ role: 'Sound', service: 'Traditional' }];
		const a = cantAlert(row, jobs, ' Back <b>next</b> week ');
		await sendLeaderAlert(db, ENV, a, { fetch: f as unknown as typeof fetch });
		expect(f).toHaveBeenCalledTimes(1);
		const mail = JSON.parse(f.mock.calls[0][1].body as string) as { html: string; text: string };
		expect(mail.text).toContain('Their note: Back <b>next</b> week');
		expect(mail.html).toContain('&lt;b&gt;next&lt;/b&gt;');
		expect(mail.text).toContain('Open Needs you: https://hub.example.org/admin');
		expect(cantAlert(row, jobs).lines).toHaveLength(1);
		expect(cantAlert(row, jobs, 'Ill', true).lines[1]).toBe('The note with it: Ill');
	});
	it('names a special service by its own name, and more than one job', () => {
		const a = cantAlert({ date: '2027-12-24', special: true, note: 'Christmas Eve, 5:00 pm' }, [
			{ role: 'Sound', service: 'Traditional' },
			{ role: 'Stream', service: 'Traditional' }
		]);
		expect(a.subject).toBe('2 jobs are open on December 24');
		expect(a.lines[0]).toContain(
			'Sound, Christmas Eve 5:00 pm and Stream, Christmas Eve 5:00 pm are open'
		);
		expect(a.lines[0]).not.toContain('Traditional');
	});
	it('says nothing for a check-in with nothing to look at', async () => {
		expect(
			await formAlert(db, 'Pat', {
				action: 'checkIn',
				by: 'Pat',
				services: 'Both',
				often: 2,
				contact: 'Email'
			} as never)
		).toBeNull();
	});
});

describe('contract 1.17 and the extra addresses', () => {
	it('keeps Roster D, a false included', async () => {
		expect((await listPeople(db)).map((p) => p.getsRota)).toEqual([false, true]);
	});
	it('saves the typed list, ends what was removed and refuses a bad one', async () => {
		await saveExtra(db, 'a@example.org\nb@example.org');
		expect(await saveExtra(db, 'not an address')).toMatchObject({ ok: false });
		await saveExtra(db, 'b@example.org');
		expect((await listExtra(db)).map((e) => e.address)).toEqual(['b@example.org']);
	});
});
