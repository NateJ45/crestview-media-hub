// Worship team emails and phone items: a worship person off the Roster (keyed guest:<id>) is
// reached at their own sign-in address through the one sender, worship leads all hear band alerts,
// a new band member is welcomed once, the band has its own monthly email, worship mail is sent as
// "Crestview Worship", and a band seat nobody has covered is a pushed "needs you" for leaders with
// words that carry only the day. Fake fetch only; placeholder names; example.org.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { messageFor } from '#lib/push-rules.js';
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
import { setBandDecline } from './band-member';
import { setChoice } from './mail-optout';
import { runBandMail, type BandMailEnv } from './band-mail';
import { startRun, sendToMember } from './member-mail';
import { forYou } from './for-you';
import { PUSH_SOURCES } from './push';

const ENV = {
	BAND_EMAILS: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org',
	ADMIN_EMAILS: ''
} as BandMailEnv;

const FROM = '2026-11-20';
const TO = '2026-12-31';
const addDays = (iso: string, n: number) =>
	new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const at = (iso: string) => new Date(`${iso}T15:00:00Z`);

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
let a = '';
let aDate = '';

const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		from: string;
		to: string[];
		subject: string;
		text: string;
	}[];
const run = (now: Date) => runBandMail(db, ENV, now, { fetch: fetcher as unknown as typeof fetch });

function user(id: string, email: string) {
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES (?, ?, ?, 1, '2026-11-01', '2026-11-01')`
		)
		.run(id, id, email);
}
function worshipLead(email: string) {
	db.raw
		.prepare(
			`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name)
			 VALUES (?, 'email', 'worship', 'lead', 'grant', 'Pat', '2026-11-01', 'Morgan Example')`
		)
		.run(email);
}

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn', 'Avery'])
		s.people.push({
			rota,
			full: `${rota} Example`,
			status: 'Not on rota',
			email: `${rota.toLowerCase()}.band@example.org`,
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
			until: null,
			colour: ''
		});
	await seedRota(db, s);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Bailey', 'Quinn']) {
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
		await setBandSkill(db, { rota, positionId: 'keys', level: 'plays', expected: null, by: 'Pat' });
	}
	await ensureBandServices(db, FROM, TO, 'Pat');
	const [x] = (await listBandServices(db, FROM, TO)).filter((v) => v.kind === 'cont' && v.needed);
	const seat = x.seats.find((q) => q.positionId === 'keys')!;
	await setBandSlot(db, {
		serviceKey: x.key,
		positionId: 'keys',
		seat: seat.seat,
		person: 'Bailey',
		expected: '',
		by: 'Pat'
	});
	a = x.key;
	aDate = x.date;
});

describe('a worship person off the Roster', () => {
	it('is emailed at their own sign-in address, as Crestview Worship, once', async () => {
		user('u-morgan', 'morgan.lead@example.org');
		worshipLead('morgan.lead@example.org');
		// First sight of the switch marks what waits as seen; a new decline after that goes.
		await run(at(addDays(aDate, -6)));
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: true });
		expect(await run(at(addDays(aDate, -6)))).toBe(1);
		const mails = sent();
		expect(mails.map((m) => m.to[0])).toEqual(['morgan.lead@example.org']);
		expect(mails[0].from).toContain('Crestview Worship');
		expect(mails[0].text).toContain("Bailey can't make");
		expect(mails[0].text).toContain('/go/stop/');
		expect(await run(at(addDays(aDate, -6)))).toBe(0);
	});

	it('hears nothing once they have stopped it, and nobody typed their address', async () => {
		user('u-morgan', 'morgan.lead@example.org');
		worshipLead('morgan.lead@example.org');
		await setChoice(db, 'guest:u-morgan', 'leaders', 'off');
		await run(at(addDays(aDate, -6)));
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: true });
		expect(await run(at(addDays(aDate, -6)))).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('gets no mail when no sign-in exists for the key', async () => {
		const r = await startRun(db, ENV, at(aDate), { fetch: fetcher as unknown as typeof fetch });
		const outcome = await sendToMember(r!, {
			kind: 'band-alert',
			ref: 'x',
			person: 'guest:nobody',
			setting: 'leaders',
			digest: { title: 't', line: 'l', path: '/p' },
			build: () => ({ subject: 's', text: 't', html: '<p>t</p>' })
		});
		expect(outcome).toBe('no-address');
		expect(fetcher).not.toHaveBeenCalled();
	});
});

describe('the band welcome', () => {
	it('goes once to a new band member, never to those already on the band', async () => {
		const t = at(addDays(aDate, -10));
		await run(t);
		expect(sent().filter((m) => /Welcome/.test(m.subject))).toEqual([]);
		await setBandMember(db, { rota: 'Avery', on: true, expected: false, by: 'Pat' });
		await run(t);
		const welcomes = sent().filter((m) => /Welcome/.test(m.subject));
		expect(welcomes.map((m) => m.to[0])).toEqual(['avery.band@example.org']);
		expect(welcomes[0].from).toContain('Crestview Worship');
		expect(welcomes[0].text).toContain('/worship-team/band');
		await run(t);
		expect(sent().filter((m) => /Welcome/.test(m.subject))).toHaveLength(1);
	});
});

describe('the band month', () => {
	it('goes on the 1st to people with a seat that month, with counts and no other names', async () => {
		const first = `${aDate.slice(0, 7)}-01`;
		await run(at(first));
		const month = sent().filter((m) => /band month/.test(m.subject));
		expect(month.map((m) => m.to[0])).toEqual(['bailey.band@example.org']);
		expect(month[0].from).toContain('Crestview Worship');
		expect(month[0].text).toContain('Piano/Keys');
		expect(month[0].text).not.toContain('Quinn');
		await run(at(first));
		expect(sent().filter((m) => /band month/.test(m.subject))).toHaveLength(1);
	});

	it('does not go on another day', async () => {
		await run(at(`${aDate.slice(0, 7)}-02`));
		expect(sent().filter((m) => /band month/.test(m.subject))).toEqual([]);
	});
});

describe('the leaders band-cover item', () => {
	it('is pushable and its words carry only the day, never a name', () => {
		expect(PUSH_SOURCES.map((s) => s.kind)).toContain('band-cover');
		const m = messageFor(
			[
				{
					kind: 'band-cover',
					key: 'band-cover:2026-12-06:svc|keys|bailey',
					at: '',
					title: "Bailey can't make Sun, Dec 6",
					detail: '',
					href: '/admin/worship/band',
					unread: true,
					priority: 'answer'
				}
			],
			1
		);
		expect(m.body).toBe('Can you help find cover for Sun, Dec 6?');
		expect(m.url).toBe('/my/schedule/2026-12-06?tab=people');
		expect(`${m.title} ${m.body} ${m.url}`).not.toMatch(/Bailey/i);
	});

	it('lists a declined seat for a worship lead off the Roster, and no one else', async () => {
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: true });
		const viewer = (roles: string[], key: string) => ({
			rota: 'Morgan Example',
			key,
			roles: roles as never,
			today: addDays(aDate, -6),
			now: at(addDays(aDate, -6)).toISOString(),
			forms: {},
			owner: {}
		});
		const lead = (
			await forYou(db, viewer(['worship:lead'], 'guest:u-morgan') as never, PUSH_SOURCES)
		).items;
		const cover = (lead as { kind: string; key: string }[]).filter((i) => i.kind === 'band-cover');
		expect(cover).toHaveLength(1);
		expect(cover[0].key).toContain(`band-cover:${aDate}:`);
		const member = (
			await forYou(db, viewer(['worship:member'], 'guest:u-pat') as never, PUSH_SOURCES)
		).items;
		expect((member as { kind: string }[]).some((i) => i.kind === 'band-cover')).toBe(false);
	});
});
