// Leader alerts, the extra addresses and Roster D. Placeholder names, fake fetch, no real Sheet.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot } from '../rota-types';
import { listPeople, upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	cantAlert,
	formAlert,
	hubTakesAlerts,
	sendLeaderAlert,
	type AlertEnv
} from './leader-alerts';
import { listExtra, saveExtra } from './mail-extra';

const ENV = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	MAIL_ALERTS: 'on',
	PUBLIC_ORIGIN: 'https://hub.example.org',
	SHEET_URL: 'https://script.example.org/exec',
	SHEET_SECRET: 'test-sheet-secret-not-real'
} as AlertEnv;
const alert = cantAlert('2027-03-07', [{ role: 'Sound', service: 'Traditional' }]);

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
	it('sends to the leaders and leaves the script alone when it works', async () => {
		const f = vi.fn(async () => new Response('{"id":"x"}'));
		await sendLeaderAlert(db, ENV, alert, { fetch: f as unknown as typeof fetch });
		expect(calls(f)).toEqual(['https://api.resend.com/emails']);
	});
	it('asks the script to send when the hub cannot', async () => {
		const f = vi.fn(async (url: unknown) =>
			String(url).includes('resend')
				? new Response('no', { status: 500 })
				: Response.json({ ok: true, version: 'v' })
		);
		await sendLeaderAlert(db, ENV, alert, { fetch: f as unknown as typeof fetch });
		expect(calls(f).some((u) => u.startsWith('https://script.example.org'))).toBe(true);
	});
	it('does nothing while off, and never silences the script in test mode', async () => {
		const f = vi.fn();
		await sendLeaderAlert(db, { ...ENV, MAIL_ALERTS: undefined }, alert, {
			fetch: f as unknown as typeof fetch
		});
		expect(f).not.toHaveBeenCalled();
		expect(hubTakesAlerts({ ...ENV, MAIL_TEST_TO: 'tester@example.org' })).toBe(false);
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
