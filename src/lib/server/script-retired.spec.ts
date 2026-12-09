// The retired script (rota master plan A9): with both rotas in the hub and SHEET_PULL not on, the
// hub never calls the Sheet script's web app. Placeholder names, fake fetch, no real Sheet.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Person, Snapshot } from '../rota-types';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { saveEnquiry } from './enquiries';
import { notifyCoordinators, retryEnquiryEmails } from './enquiry-notify';
import { cantAlert, sendLeaderAlert, type AlertEnv } from './leader-alerts';
import { hubMailOn, mailTransport, sendMail } from './mail';
import { callAction, scriptRetired } from './sheet';

const SHEET = {
	SHEET_SECRET: 's'.repeat(64),
	SHEET_URL: 'https://script.example.org/exec'
};
const RETIRED = { ...SHEET, AV_IN_HUB: 'on', CREATIVE_IN_HUB: 'on' };
const SENDER = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>'
};
const NOW = new Date('2026-12-09T15:00:00Z');

/** Every URL a fake fetch was asked for. */
const urls = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String(c[0]));
const toScript = (f: ReturnType<typeof vi.fn>) =>
	urls(f).filter((u) => u.startsWith(SHEET.SHEET_URL));

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [
		{ ...snap.people[0], rota: 'Sam', email: 'sam@example.org' } as Person,
		{ ...snap.people[0], rota: 'Pat', email: 'pat@example.org' } as Person
	];
	snap.setup = { ...snap.setup, coordinators: 'Sam' };
	await upsertSnapshot(db, snap);
});

describe('scriptRetired', () => {
	it('is true only with both rotas in the hub and SHEET_PULL not on', () => {
		expect(scriptRetired(RETIRED)).toBe(true);
		expect(scriptRetired({ ...SHEET, AV_IN_HUB: 'on' })).toBe(false);
		expect(scriptRetired({ ...SHEET, CREATIVE_IN_HUB: 'on' })).toBe(false);
		expect(scriptRetired({ ...RETIRED, SHEET_PULL: 'on' })).toBe(false);
	});
});

describe('nothing reaches the script once it is retired', () => {
	const mail: Action[] = [
		{ action: 'sendSignIn', by: 'app', email: 'sam@example.org', url: 'https://hub.example.org/x' },
		{
			action: 'notifyEnquiry',
			by: 'app',
			name: 'Sam',
			contact: 'sam@example.org',
			job: 'Sound',
			when: NOW.toISOString()
		},
		{
			action: 'sendTeamMail',
			by: 'app',
			to: 'sam@example.org',
			subject: 's',
			text: 't',
			html: 'h'
		},
		{ action: 'leaderAlert', by: 'app', subject: 's', lines: ['l'] }
	] as Action[];

	it('callAction refuses every mail action without a request', async () => {
		for (const a of mail) {
			const f = vi.fn();
			expect(
				await callAction({ ...RETIRED, DB: db }, a, f as unknown as typeof fetch)
			).toMatchObject({ ok: false, reason: 'forbidden' });
			expect(f).not.toHaveBeenCalled();
		}
	});

	it('SHEET_PULL on sends them to the script again (the way back)', async () => {
		const f = vi.fn(async () => Response.json({ ok: true, version: 'v' }));
		await callAction(
			{ ...RETIRED, SHEET_PULL: 'on', DB: db },
			mail[0],
			f as unknown as typeof fetch
		);
		expect(toScript(f)).toHaveLength(1);
	});

	it('the hub is the only sender: its switches count as on and the relay is gone', () => {
		expect(hubMailOn(RETIRED, 'signin')).toBe(true);
		expect(hubMailOn(RETIRED, 'enquiry')).toBe(true);
		expect(mailTransport({ ...RETIRED, MAIL_RELAY: 'on' })).toBeNull();
		expect(mailTransport({ ...RETIRED, ...SENDER, MAIL_RELAY: 'on' })).toBe('api');
	});

	it('sendMail with no API sender sends nothing', async () => {
		const f = vi.fn();
		const r = await sendMail(
			{ ...RETIRED, MAIL_RELAY: 'on' },
			{ to: 'sam@example.org', subject: 's', text: 't', html: 'h' },
			{ fetch: f as unknown as typeof fetch }
		);
		expect(r.ok).toBe(false);
		expect(f).not.toHaveBeenCalled();
	});

	it('an enquiry goes through the hub; a failure is "failed", retried by the pull, never the script', async () => {
		const saved = (
			await saveEnquiry(db, { name: 'Jordan', contact: 'j@example.org', job: 'pp' }, 'h1', NOW)
		).saved!;
		const env = { ...RETIRED, ...SENDER, DB: db };
		const call = vi.fn(callAction);
		const down = vi.fn(async () => new Response('no', { status: 500 }));
		expect(
			await notifyCoordinators(db, env, saved, call, NOW, down as unknown as typeof fetch)
		).toBe('failed');
		expect(call).not.toHaveBeenCalled();
		expect(toScript(down)).toEqual([]);

		const up = vi.fn(async () => new Response('{"id":"x"}'));
		const later = new Date(NOW.getTime() + 20 * 60_000);
		expect(await retryEnquiryEmails(db, env, later, call, up as unknown as typeof fetch)).toBe(1);
		expect(call).not.toHaveBeenCalled();
		expect(urls(up).every((u) => u === 'https://api.resend.com/emails')).toBe(true);
	});

	it('a leader alert the hub could not send is not handed to the script', async () => {
		const env = {
			...RETIRED,
			...SENDER,
			MAIL_ALERTS: 'on',
			PUBLIC_ORIGIN: 'https://hub.example.org'
		} as AlertEnv;
		const f = vi.fn(async () => new Response('no', { status: 500 }));
		await sendLeaderAlert(
			db,
			env,
			cantAlert('2027-03-07', [{ role: 'Sound', service: 'Traditional' }]),
			{
				fetch: f as unknown as typeof fetch
			}
		);
		expect(urls(f).length).toBeGreaterThan(0);
		expect(toScript(f)).toEqual([]);
	});
});
