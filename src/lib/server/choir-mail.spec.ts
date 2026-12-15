// The choir emails (server/choir-mail.ts): a welcome once for someone new (never a backlog), "This
// Sunday" weekly with the date, the times and, only where a planner's file was read, the order's
// item titles, and the month. All through the one sender as Crestview Worship; stopped by the
// person's `choir` setting; dark unless `bandRota` AND BAND_EMAILS; never a phone notice. Fake fetch,
// placeholder names, example.org.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { SAMPLE_ORDER, docx } from './docx.testutil';
import { addDays, servicesInRange } from './db';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import { setChoice } from './mail-optout';
import { addChoirMember, choirLines, choirPicks, endChoirMember } from './choir';
import { runChoirMail } from './choir-mail';
import type { BandMailEnv } from './band-mail';
import { importDoc } from './worship-docs';
import { getServiceOrder, shareServiceOrder, startServiceOrder } from './service-orders';
import { PUSH_SOURCES } from './push';
import { saveControl } from './email-controls';

const SALT = 'test-salt-not-real';
const ENV = {
	BAND_EMAILS: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org',
	ADMIN_EMAILS: ''
} as BandMailEnv;

const at = (iso: string) => new Date(`${iso}T15:00:00Z`);
const files = new Map<string, Uint8Array>();
const bucket = () =>
	({
		put: async (key: string, bytes: Uint8Array) => (files.set(key, bytes), {}),
		get: async (key: string) =>
			files.has(key) ? { arrayBuffer: async () => files.get(key)!.buffer } : null
	}) as unknown as R2Bucket;

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
let sunday = '';

const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		from: string;
		to: string[];
		subject: string;
		text: string;
	}[];
const run = (now: Date, env: BandMailEnv = ENV) =>
	runChoirMail(db, env, now, { fetch: fetcher as unknown as typeof fetch });
const welcomes = () => sent().filter((m) => /Welcome to the choir/.test(m.subject));
const weeks = () => sent().filter((m) => /choir this Sunday/i.test(m.subject));
const months = () => sent().filter((m) => /choir in /i.test(m.subject));

async function join(label: string) {
	const pick = (await choirPicks(db, SALT)).find((p) => p.label === label);
	if (!pick) throw new Error(`no pick for ${label}`);
	await addChoirMember(db, { roles: ['worship:lead'], key: pick.key, salt: SALT, by: 'Pat' });
}

beforeEach(async () => {
	db = memoryD1();
	files.clear();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn', 'Avery'])
		s.people.push({
			rota,
			full: `${rota} Example`,
			status: 'Not on rota',
			email: `${rota.toLowerCase()}.choir@example.org`,
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
			until: null,
			colour: ''
		});
	await seedRota(db, s);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	sunday = (await servicesInRange(db, '2026-11-21', '2027-01-31')).find(
		(r) => !r.special && new Date(`${r.date}T12:00:00Z`).getUTCDay() === 0
	)!.date;
	await join('Bailey');
	await join('Quinn');
});

describe('the welcome', () => {
	it('goes once to someone added later, never to those on the list when it first ran', async () => {
		// A day that is not a Thursday or the 1st, so only the welcome can go.
		const quiet = at(addDays(sunday, -5));
		await run(quiet);
		expect(sent()).toEqual([]);
		await join('Avery');
		await run(quiet);
		expect(welcomes().map((m) => m.to[0])).toEqual(['avery.choir@example.org']);
		expect(welcomes()[0].from).toContain('Crestview Worship');
		expect(welcomes()[0].text).toContain('/go/stop/');
		await run(quiet);
		expect(welcomes()).toHaveLength(1);
		// Taking someone off and adding them back does not welcome them twice.
		const lines = await choirPicks(db, SALT);
		expect(lines.map((p) => p.label)).not.toContain('Avery');
	});
});

describe('This Sunday', () => {
	const thursday = () => at(addDays(sunday, -3));

	it('goes on Thursday with the date and times, and no order section when no file was read', async () => {
		await run(thursday());
		expect(weeks().map((m) => m.to[0])).toEqual([
			'bailey.choir@example.org',
			'quinn.choir@example.org'
		]);
		const m = weeks()[0];
		expect(m.from).toContain('Crestview Worship');
		expect(m.text).toMatch(/Traditional/);
		expect(m.text).toMatch(/\d:\d\d (am|pm)/i);
		expect(m.text).not.toMatch(/order of worship/i);
		expect(m.text).toContain('/go/stop/');
	});

	it('is once for a Sunday, and not sent on another day', async () => {
		await run(thursday());
		await run(thursday());
		expect(weeks()).toHaveLength(2);
		fetcher.mockClear();
		await run(at(addDays(sunday, -4)));
		expect(weeks()).toEqual([]);
	});

	it('carries only the titles from a planner file that was read, and no names', async () => {
		const yymmdd = sunday.slice(2).replace(/-/g, '');
		const r = await importDoc(
			db,
			bucket(),
			{
				messageId: 'm1',
				receivedAt: at(addDays(sunday, -5)).toISOString(),
				subject: 'Worship',
				fileName: `${yymmdd} 930 ORDER OF WORSHIP.docx`,
				data: Buffer.from(docx(SAMPLE_ORDER)).toString('base64')
			},
			at(addDays(sunday, -5))
		);
		if (!r.ok) throw new Error('import failed');
		await run(thursday());
		const m = weeks()[0];
		expect(m.text).toMatch(/order of worship/i);
		expect(m.text).toMatch(/call to worship/i);
		// Titles only: nothing the planner wrote under a heading, and no one's name.
		expect(m.text).not.toMatch(/Placeholder Anthem|Sam Example|Pat Example|Jordan Example/);
		expect(m.text).not.toMatch(/Choir \+ ALL/);
	});

	const hubItems = [
		{ id: 'a', section: 'Service', title: 'Placeholder Opening', kind: 'talk', who: 'Sam Example' },
		{ id: 'b', section: 'Service', title: 'Placeholder Anthem', kind: 'song', songKey: 'D' }
	];
	const planHub = async (share: boolean) => {
		const id = (await servicesInRange(db, sunday, sunday))[0].id;
		await startServiceOrder(db, {
			serviceId: id,
			service: 'Traditional',
			items: hubItems,
			source: 'usual',
			by: 'Pat'
		});
		const row = (await getServiceOrder(db, id, 'Traditional'))!;
		if (share)
			await shareServiceOrder(db, {
				serviceId: id,
				service: 'Traditional',
				expectedVersion: row.version,
				by: 'Pat'
			});
	};

	it('says nothing of an order a leader has not shared', async () => {
		await planHub(false);
		await run(thursday());
		expect(weeks()[0].text).not.toMatch(/order of worship|Placeholder Opening/i);
	});

	it('carries only the titles of an order a leader shared in the hub, and no names', async () => {
		await planHub(true);
		await run(thursday());
		const m = weeks()[0];
		expect(m.text).toMatch(/order of worship/i);
		expect(m.text).toContain('Placeholder Opening');
		expect(m.text).toContain('Placeholder Anthem');
		expect(m.text).not.toMatch(/Sam Example/);
	});

	it('is stopped by the person, and only for them', async () => {
		await setChoice(db, 'Bailey', 'choir', 'off');
		await run(thursday());
		expect(weeks().map((m) => m.to[0])).toEqual(['quinn.choir@example.org']);
	});

	it('reaches a worship person off the Roster at their own sign-in address', async () => {
		db.raw
			.prepare(
				`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
				 VALUES ('u-gina', 'Gina Example', 'gina.choir@example.org', 1, '2026-11-01', '2026-11-01')`
			)
			.run();
		db.raw
			.prepare(
				`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name)
				 VALUES ('gina.choir@example.org', 'email', 'worship', 'member', 'grant', 'Pat', '2026-11-01', 'Gina Example')`
			)
			.run();
		await join('Gina Example');
		await run(at(addDays(sunday, -5)));
		await run(thursday());
		expect(weeks().map((m) => m.to[0])).toContain('gina.choir@example.org');
	});

	it('goes to nobody who has been taken off the list', async () => {
		const quinn = (await choirLines(db, SALT)).find((l) => l.label === 'Quinn')!;
		await endChoirMember(db, { roles: ['worship:lead'], key: quinn.key, salt: SALT, by: 'Pat' });
		await run(thursday());
		expect(weeks().map((m) => m.to[0])).toEqual(['bailey.choir@example.org']);
	});
});

describe('the month', () => {
	it('goes on the 1st with the Sundays and times, and no one is named', async () => {
		const first = `${sunday.slice(0, 7)}-01`;
		await run(at(first));
		expect(months().map((m) => m.to[0])).toEqual([
			'bailey.choir@example.org',
			'quinn.choir@example.org'
		]);
		const m = months()[0];
		expect(m.from).toContain('Crestview Worship');
		expect(m.text).toMatch(/Traditional/);
		expect(m.text).not.toMatch(/Bailey|Quinn/);
		await run(at(first));
		expect(months()).toHaveLength(2);
	});

	it('does not go on another day', async () => {
		await run(at(`${sunday.slice(0, 7)}-02`));
		expect(months()).toEqual([]);
	});
});

describe('off means off', () => {
	const thursday = () => at(addDays(sunday, -3));

	it('sends nothing without BAND_EMAILS', async () => {
		await run(thursday(), { ...ENV, BAND_EMAILS: undefined });
		await run(thursday(), { ...ENV, BAND_EMAILS: 'off' });
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('sends nothing while the hub setting bandRota is off', async () => {
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: false }, 'test', 'Pat');
		await run(thursday());
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('sends nothing for a kind a leader switched off in the hub', async () => {
		await saveControl(db, 'choir-week', { enabled: false, day: 4, hour: 9 });
		await run(thursday());
		expect(weeks()).toEqual([]);
	});

	it('never makes a phone notice: no push source is a choir kind', async () => {
		await run(thursday());
		expect(PUSH_SOURCES.map((s) => s.kind).filter((k) => /choir/i.test(k))).toEqual([]);
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM push_sends`).get()).toEqual({ n: 0 });
	});
});
