// The leaders' email controls: the cooldown race, off switches, words on a real send, Send now, and
// who may use the page. Placeholder names, fake fetch.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { can } from '../capabilities';
import { EMAIL_CONTROLS, controlKeyFor, dueNow, settingOf } from '../email-controls';
import { SERVICE_SLOT_KEYS, type Person, type Service, type Snapshot } from '../rota-types';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { askSendNow, readControls, saveControl, sendNowState } from './email-controls';
import { SAMPLE_KINDS } from './email-samples';
import { runSendNow, type SendNowEnv } from './email-send-now';
import { runLaterMail } from './later-mail';

const ENV = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org',
	MAIL_DATES: 'on'
} as SendNowEnv;
// 11 am church time, on a day that is not the 25th.
const NOW = new Date('2027-03-10T16:00:00Z');

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
const deps = () => ({ fetch: fetcher as unknown as typeof fetch });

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
	snap.people = [person('Sam')];
	const row: Service = { ...snap.services[0], id: 'r1', date: '2027-04-04', special: false };
	for (const k of SERVICE_SLOT_KEYS) row.slots[k] = '';
	row.slots[SERVICE_SLOT_KEYS[0]] = 'Sam';
	snap.services = [row];
	await upsertSnapshot(db, snap);
});

describe('who may', () => {
	it('is leaders and admins only', () => {
		expect(can(['coordinator'], 'emails.manage')).toBe(true);
		expect(can(['admin'], 'emails.manage')).toBe(true);
		expect(can(['volunteer'], 'emails.manage')).toBe(false);
		expect(can(['editor'], 'emails.manage')).toBe(false);
		expect(can(['viewer'], 'emails.manage')).toBe(false);
	});
});

describe('the registry', () => {
	it('has a row for every sample email, and Send now on digests only', () => {
		const drawn = Object.values(EMAIL_CONTROLS).map((c) => c.sample);
		expect([...drawn].sort()).toEqual([...SAMPLE_KINDS].sort());
		const now = Object.entries(EMAIL_CONTROLS).filter(([, c]) => 'sendNow' in c && c.sendNow);
		expect(now.map(([k]) => k).sort()).toEqual(['dates', 'digest', 'wednesday']);
		expect(controlKeyFor('news-now')).toBe('news');
	});

	it('keeps sign-in always on, and reads a stored day and hour', () => {
		expect(settingOf('sign-in', { enabled: 0, day: null, hour: null }).enabled).toBe(true);
		const s = settingOf('wednesday', { enabled: 1, day: 2, hour: 14 });
		expect(dueNow('wednesday', s, { day: '2027-03-09', hour: 14, weekday: 2 })).toBe(true);
		expect(dueNow('wednesday', s, { day: '2027-03-09', hour: 13, weekday: 2 })).toBe(false);
		expect(dueNow('wednesday', s, { day: '2027-03-10', hour: 14, weekday: 3 })).toBe(false);
	});
});

describe('send now', () => {
	it('lets two presses at once make one ask, then rests 12 hours', async () => {
		const both = await Promise.all([askSendNow(db, 'dates', NOW), askSendNow(db, 'dates', NOW)]);
		expect(both.filter(Boolean)).toHaveLength(1);
		const later = new Date(NOW.getTime() + 11 * 3600_000);
		expect(await askSendNow(db, 'dates', later)).toBeNull();
		expect((await sendNowState(db, 'dates', later)).again).toBeTruthy();
		const after = new Date(NOW.getTime() + 13 * 3600_000);
		expect(await askSendNow(db, 'dates', after)).toBeTruthy();
	});

	it('is never offered to a per-person email', async () => {
		expect(await askSendNow(db, 'cover-ask', NOW)).toBeNull();
		expect(await askSendNow(db, 'sign-in', NOW)).toBeNull();
	});

	it('sends once from the pull, and never twice to one person', async () => {
		await askSendNow(db, 'dates', NOW);
		expect(await runSendNow(db, ENV, NOW, deps())).toBe(1);
		expect(await runSendNow(db, ENV, NOW, deps())).toBe(0);
		expect(await runSendNow(db, ENV, NOW, deps())).toBe(0);
		expect(fetcher).toHaveBeenCalledTimes(1);
	});

	it('sends nothing with the Worker switch off', async () => {
		await askSendNow(db, 'dates', NOW);
		expect(await runSendNow(db, { ...ENV, MAIL_DATES: undefined }, NOW, deps())).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
	});
});

describe('a stored choice', () => {
	const on25 = new Date('2027-03-25T16:00:00Z');

	it('off in the hub sends and writes nothing', async () => {
		await saveControl(db, 'dates', { enabled: false, day: 25, hour: 9 });
		expect((await readControls(db)).dates.enabled).toBe(false);
		expect(await runLaterMail(db, ENV, on25, deps())).toBe(0);
		const rows = await db.prepare(`SELECT COUNT(*) AS n FROM member_mail`).first<{ n: number }>();
		expect(rows?.n).toBe(0);
	});

	it('moves the day the pull sends', async () => {
		await saveControl(db, 'dates', { enabled: true, day: 10, hour: 9 });
		expect(await runLaterMail(db, ENV, on25, deps())).toBe(0);
		expect(await runLaterMail(db, ENV, NOW, deps())).toBe(1);
	});

	it('puts the published words on a real send', async () => {
		const at = NOW.toISOString();
		const meta = JSON.stringify({ subject: 'Hello {firstName}', intro: 'A leader wrote this.' });
		const { createDocument, publish } = await import('./documents');
		const made = await createDocument(
			db,
			{ kind: 'email', slug: 'dates', title: 'Dates', body: '', meta: JSON.parse(meta) },
			'Pat'
		);
		if (!made.ok) throw new Error(`not made at ${at}`);
		await publish(db, made.doc.id, 'Pat');
		await saveControl(db, 'dates', { enabled: true, day: 10, hour: 9 });
		await runLaterMail(db, ENV, NOW, deps());
		const body = JSON.parse((fetcher.mock.calls[0][1] as RequestInit).body as string);
		expect(body.subject).toBe('Hello Sam');
		expect(body.text).toContain('A leader wrote this.');
	});
});

it('leader-cant is switched by MAIL_ALERTS, as leader-alerts.ts reads it', () => {
	expect(EMAIL_CONTROLS['leader-cant'].secrets).toEqual(['MAIL_ALERTS']);
});
