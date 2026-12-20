// Worship band emails (step 5): dark unless the hub setting AND BAND_EMAILS are on, the week email
// goes once and only to people holding a seat in the next seven days, the Friday nudge only for an
// unanswered seat (and makes one phone notice), leader alerts go once with no backlog, stop links
// and a person's own setting are honoured, test mode reaches only MAIL_TEST_TO. Fake fetch only;
// placeholder names and example.org.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import {
	ensureBandServices,
	listBandServices,
	setBandMember,
	setBandSkill,
	setBandSlot
} from './band-rota';
import { saveBandCheckIn, setBandConfirm, setBandDecline } from './band-member';
import { saveSetlistRow, setSingerKey } from './band-setlist';
import { setChoice } from './mail-optout';
import { parseServiceKey } from '#lib/band.js';
import { getServiceOrder, shareServiceOrder, startServiceOrder } from './service-orders';
import { bandSeatNotices, runBandMail, type BandMailEnv } from './band-mail';

const ENV = {
	BAND_EMAILS: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org',
	ADMIN_EMAILS: 'avery.lead@example.org'
} as BandMailEnv;

const FROM = '2026-11-20';
const TO = '2026-12-31';
const addDays = (iso: string, n: number) =>
	new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** 10 am at the church (winter): 15:00 UTC. */
const at = (iso: string) => new Date(`${iso}T15:00:00Z`);

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
let a = '';
let b = '';
let aDate = '';

const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		from: string;
		to: string[];
		subject: string;
		text: string;
		headers?: Record<string, string>;
	}[];
const run = (now: Date, env: BandMailEnv = ENV) =>
	runBandMail(db, env, now, { fetch: fetcher as unknown as typeof fetch });
const wed = () => at(addDays(aDate, -4));
const fri = () => at(addDays(aDate, -2));
const bandMailRows = async () => (await db.prepare(`SELECT claim FROM band_mail`).all()).results;

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn', 'Rowan', 'Avery'])
		s.people.push({
			rota,
			full: `${rota} Example`,
			status: 'Not on rota',
			email: rota === 'Avery' ? 'avery.lead@example.org' : `${rota.toLowerCase()}.band@example.org`,
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
			until: null,
			colour: ''
		});
	await seedRota(db, s);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Bailey', 'Quinn', 'Rowan']) {
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
		await setBandSkill(db, { rota, positionId: 'keys', level: 'plays', expected: null, by: 'Pat' });
	}
	await ensureBandServices(db, FROM, TO, 'Pat');
	const [x, y] = (await listBandServices(db, FROM, TO)).filter(
		(v) => v.kind === 'cont' && v.needed
	);
	const seatOf = (v: typeof x) => v.seats.find((q) => q.positionId === 'keys')!;
	for (const [v, person] of [
		[x, 'Bailey'],
		[y, 'Quinn']
	] as const)
		await setBandSlot(db, {
			serviceKey: v.key,
			positionId: 'keys',
			seat: seatOf(v).seat,
			person,
			expected: '',
			by: 'Pat'
		});
	a = x.key;
	b = y.key;
	aDate = x.date;
});

describe('off by default', () => {
	it('does nothing without the secret, with a wrong value, or with the hub setting off', async () => {
		expect(await run(wed(), { ...ENV, BAND_EMAILS: undefined })).toBe(0);
		expect(await run(wed(), { ...ENV, BAND_EMAILS: 'yes' })).toBe(0);
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: false }, 'test', 'Pat');
		expect(await run(wed())).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
		expect(await bandMailRows()).toEqual([]);
	});

	it('does nothing with no mail sender', async () => {
		expect(await run(wed(), { ...ENV, MAIL_API_KEY: undefined })).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
	});
});

describe('the band week', () => {
	it('goes once, only to a person holding a seat in the next seven days', async () => {
		const song = await saveSetlistRow(db, {
			serviceKey: a,
			title: 'Placeholder Song',
			songKey: 'G',
			bpm: '',
			chartUrl: '',
			recordingUrl: '',
			by: 'Pat'
		});
		if (!song.ok) throw new Error('song');
		await setSingerKey(db, { setlistId: song.id, rota: 'Bailey', songKey: 'E', by: 'Bailey' });
		expect(await run(wed())).toBe(1);
		const mails = sent();
		expect(mails.map((m) => m.to[0])).toEqual(['bailey.band@example.org']);
		expect(mails[0].text).toContain('Piano/Keys');
		expect(mails[0].text).toContain('Placeholder Song, in E');
		expect(mails[0].text).toContain('https://hub.example.org/worship-team/band');
		// Quinn's seat is a week later, Rowan holds nothing, Pat is not in the band.
		expect(JSON.stringify(mails)).not.toContain('quinn.band');
		expect(JSON.stringify(mails)).not.toContain('rowan.band');
		expect(await run(wed())).toBe(0);
		expect(await run(new Date(wed().getTime() + 3 * 3600_000))).toBe(0);
		expect(sent()).toHaveLength(1);
	});

	it('carries the short order only when a leader has shared one, titles and keys', async () => {
		const serviceId = parseServiceKey(a)!.serviceId;
		const items = [
			{
				id: 'a',
				section: 'Service',
				title: 'Placeholder Welcome',
				kind: 'talk',
				who: 'Sam Example'
			},
			{ id: 'b', section: 'Service', title: 'Placeholder Anthem', kind: 'song', songKey: 'D' }
		];
		await startServiceOrder(db, {
			serviceId,
			service: 'Contemporary',
			items,
			source: 'usual',
			by: 'Pat'
		});
		expect(await run(wed())).toBe(1);
		expect(sent()[0].text).not.toContain('Placeholder Anthem');
		fetcher.mockClear();
		db.raw.prepare(`DELETE FROM member_mail`).run();
		const row = (await getServiceOrder(db, serviceId, 'Contemporary'))!;
		await shareServiceOrder(db, {
			serviceId,
			service: 'Contemporary',
			expectedVersion: row.version,
			by: 'Pat'
		});
		expect(await run(wed())).toBe(1);
		const text = sent()[0].text;
		expect(text).toContain('Placeholder Welcome');
		expect(text).toContain('Placeholder Anthem, in D');
		expect(text).not.toContain('Sam Example');
	});

	it('does not go on another day, and leaves out a seat the person declined', async () => {
		expect(await run(at(addDays(aDate, -3)))).toBe(0);
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: true });
		// Only the leader hears of the decline: Bailey gets no week email for the seat.
		expect(await run(wed())).toBe(1);
		expect(sent().map((m) => m.to[0])).toEqual(['avery.lead@example.org']);
	});

	it('carries the stop link, honours the person setting, and test mode reaches only the tester', async () => {
		await run(wed());
		const m = sent()[0];
		expect(m.text).toContain('/go/stop/');
		expect(m.headers?.['List-Unsubscribe'] ?? m.text).toBeTruthy();
		await setChoice(db, 'bailey', 'band', 'off');
		fetcher.mockClear();
		expect(await run(wed(), { ...ENV, MAIL_TEST_TO: 'tester@example.org' })).toBe(0);
		await setChoice(db, 'bailey', 'band', 'instant');
		expect(await run(wed(), { ...ENV, MAIL_TEST_TO: 'tester@example.org' })).toBe(1);
		expect(new Set(sent().map((x) => x.to[0]))).toEqual(new Set(['tester@example.org']));
	});
});

describe('a band member off the Roster', () => {
	it('gets the week email at their sign-in address, and a phone notice by key', async () => {
		db.raw
			.prepare(
				`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES ('u-pat', 'Jordan Example', 'jordan.guest@example.org', 1, '2026-11-01', '2026-11-01')`
			)
			.run();
		const g = 'guest:u-pat';
		await setBandMember(db, { rota: g, on: true, expected: false, by: 'Pat' });
		const svc = (await listBandServices(db, FROM, TO)).find((v) => v.key === a)!;
		const seat = svc.seats.find((q) => q.positionId === 'keys')!;
		await setBandSlot(db, {
			serviceKey: a,
			positionId: 'keys',
			seat: seat.seat,
			person: g,
			expected: 'Bailey',
			by: 'Pat'
		});
		expect(await run(wed())).toBe(1);
		expect(sent().map((m) => m.to[0])).toEqual(['jordan.guest@example.org']);
		expect(JSON.stringify(sent())).not.toContain('u-pat');
		// The Friday nudge: one email and one phone notice, keyed by the guest key.
		expect(await run(fri())).toBe(2);
		expect((await bandSeatNotices(db, g, addDays(aDate, -2), fri())).map((n) => n.key)).toEqual([
			`band-seat:${a}`
		]);
	});
});

describe('the Friday nudge', () => {
	it('is only for an unanswered seat and makes one phone notice, once', async () => {
		await setBandConfirm(db, { rota: 'Bailey', serviceKey: a, on: true });
		expect(await run(fri())).toBe(0);
		expect(await bandSeatNotices(db, 'Bailey', addDays(aDate, -2), fri())).toEqual([]);
		await setBandConfirm(db, { rota: 'Bailey', serviceKey: a, on: false });
		// one email plus one phone notice
		expect(await run(fri())).toBe(2);
		expect(sent()).toHaveLength(1);
		expect(sent()[0].subject).toContain('Will you be there');
		const notices = await bandSeatNotices(db, 'Bailey', addDays(aDate, -2), fri());
		expect(notices.map((n) => n.key)).toEqual([`band-seat:${a}`]);
		expect(notices[0].position).toBe('Piano/Keys');
		expect(await run(fri())).toBe(0);
		// answered: the notice goes away by itself
		await setBandConfirm(db, { rota: 'Bailey', serviceKey: a, on: true });
		expect(await bandSeatNotices(db, 'Bailey', addDays(aDate, -2), fri())).toEqual([]);
		// someone else never sees it
		expect(await bandSeatNotices(db, 'Rowan', addDays(aDate, -2), fri())).toEqual([]);
	});
});

describe('leader alerts', () => {
	it('send once to a leader, by first name, and never a backlog', async () => {
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: true });
		// The switch is first seen on now: what already waits is marked seen, nothing goes.
		expect(await run(at(addDays(aDate, -6)))).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
		// A new decline after that goes, to the leader only.
		await setBandDecline(db, { rota: 'Quinn', serviceKey: b, on: true });
		expect(await run(at(addDays(aDate, -6)))).toBe(1);
		const m = sent()[0];
		expect(m.to[0]).toBe('avery.lead@example.org');
		expect(m.text).toContain("Quinn can't make Piano/Keys");
		expect(m.text).not.toContain('Example');
		expect(m.text).not.toContain('quinn.band');
		expect(m.text).toMatch(/Open the service: https:\/\/\S+\/my\/schedule\/[\d-]+\?tab=people/);
		expect(await run(at(addDays(aDate, -6)))).toBe(0);
		expect(sent()).toHaveLength(1);
	});

	it('tell a leader about a check-in sent after the switch went on', async () => {
		await run(at(addDays(aDate, -6)));
		await saveBandCheckIn(
			db,
			'Rowan',
			{ services: '', maxPerMonth: '2', wants: ['keys'], note: '' },
			new Date(at(addDays(aDate, -6)).getTime() + 60_000)
		);
		expect(await run(at(addDays(aDate, -6)))).toBe(1);
		expect(sent()[0].text).toContain('Rowan sent a check-in');
		expect(sent()[0].text).toMatch(/Open People: \S+\/my\/team\/people\?team=worship&view=band/);
	});

	it('wait for quiet hours to end without being lost', async () => {
		await run(at(addDays(aDate, -6)));
		await setBandDecline(db, { rota: 'Quinn', serviceKey: b, on: true });
		// 2 am church time is quiet: held, nothing recorded as done.
		expect(await run(new Date(`${addDays(aDate, -6)}T07:00:00Z`))).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
		expect(await run(at(addDays(aDate, -6)))).toBe(1);
	});
});
