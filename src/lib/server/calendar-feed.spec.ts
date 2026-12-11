// The personal calendar feed over the real migrations (node:sqlite) and the fixture rota
// (placeholder names): the token is signed with a per-person salt, a reset turns old links
// off, and the feed carries only the person's own jobs, never anyone else's name.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { claimShoot, createShoot, getShoot } from './shoots';
import { assignPlace, saveEvent } from './events';
import { signToken, verifyToken } from './go-links';
import {
	buildFeed,
	ensureSalt,
	feedLinks,
	feedSalt,
	oneEventCalendar,
	resetSalt,
	shootEvent,
	signFeedToken,
	verifyFeedToken
} from './calendar-feed';

const SECRET = 'test-link-secret';
const TODAY = '2026-11-21';
const NOW = Date.parse('2026-11-21T15:00:00Z');
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const saltOf = (p: string) => feedSalt(db, p);
const tokenOf = (url: string) => url.split('/cal/')[1].replace(/\.ics$/, '');

describe('feed links', () => {
	it('are off without LINK_SECRET', async () => {
		expect(await feedLinks({ PUBLIC_ORIGIN: 'https://hub.example' }, db, 'Pat')).toBeNull();
	});

	it('give an https and a webcal address that verify to the person', async () => {
		const links = (await feedLinks(
			{ LINK_SECRET: SECRET, PUBLIC_ORIGIN: 'https://hub.example' },
			db,
			'Pat',
			undefined,
			NOW
		))!;
		expect(links.https).toMatch(/^https:\/\/hub\.example\/cal\/[\w-]+\.[\w-]+\.ics$/);
		expect(links.webcal).toBe(links.https.replace('https:', 'webcal:'));
		expect(await verifyFeedToken(SECRET, tokenOf(links.https), saltOf, NOW)).toBe('Pat');
	});

	it('stay the same address all day, so a page showing them reads as unchanged', async () => {
		const env = { LINK_SECRET: SECRET, PUBLIC_ORIGIN: 'https://hub.example' };
		const day = Math.floor(NOW / 86_400_000) * 86_400_000;
		const morning = (await feedLinks(env, db, 'Pat', undefined, day + 60_000))!;
		const evening = (await feedLinks(env, db, 'Pat', undefined, day + 86_340_000))!;
		const tomorrow = (await feedLinks(env, db, 'Pat', undefined, day + 86_460_000))!;
		expect(evening.https).toBe(morning.https);
		expect(tomorrow.https).not.toBe(morning.https);
		expect(await verifyFeedToken(SECRET, tokenOf(morning.https), saltOf, day + 86_340_000)).toBe(
			'Pat'
		);
	});

	it('stop working after a reset, an expiry, a changed name or a different secret', async () => {
		const salt = await ensureSalt(db, 'Pat');
		const exp = Math.floor(NOW / 1000) + 3600;
		const token = await signFeedToken(SECRET, 'Pat', salt, exp);
		expect(await verifyFeedToken(SECRET, token, saltOf, NOW)).toBe('Pat');
		expect(await verifyFeedToken('other', token, saltOf, NOW)).toBeNull();
		expect(await verifyFeedToken(SECRET, token, saltOf, NOW + 7200_000)).toBeNull();
		// Someone edits the payload to another person: the signature no longer matches.
		const [, sig] = token.split('.');
		const forged = `${Buffer.from(JSON.stringify([1, 'Sam', exp])).toString('base64url')}.${sig}`;
		await ensureSalt(db, 'Sam');
		expect(await verifyFeedToken(SECRET, forged, saltOf, NOW)).toBeNull();
		await resetSalt(db, 'Pat');
		expect(await verifyFeedToken(SECRET, token, saltOf, NOW)).toBeNull();
		expect(await verifyFeedToken(SECRET, 'junk', saltOf, NOW)).toBeNull();
	});

	it('never pass as a /go token, nor a /go token as a feed', async () => {
		const salt = await ensureSalt(db, 'Pat');
		const feed = await signFeedToken(SECRET, 'Pat', salt, Math.floor(NOW / 1000) + 3600);
		expect((await verifyToken(SECRET, 'sunday', feed, NOW)).ok).toBe(false);
		const go = await signToken(SECRET, {
			kind: 'sunday',
			person: 'Pat',
			service: '2026-11-22',
			exp: Math.floor(NOW / 1000) + 3600
		});
		expect(await verifyFeedToken(SECRET, go, saltOf, NOW)).toBeNull();
	});
});

describe('the feed', () => {
	it('is a valid calendar of the person own jobs, with arrival time and no other names', async () => {
		const ics = (await buildFeed(db, 'Pat', TODAY, new Date(NOW)))!;
		const lines = ics.split('\r\n');
		expect(lines[0]).toBe('BEGIN:VCALENDAR');
		expect(lines.at(-2)).toBe('END:VCALENDAR');
		expect(lines.every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
		expect(ics).toContain('BEGIN:VTIMEZONE');
		const events = ics.split('BEGIN:VEVENT').length - 1;
		expect(events).toBe(ics.split('END:VEVENT').length - 1);
		expect(events).toBeGreaterThan(0);
		// Pat is on Traditional Sound on 22 November.
		expect(ics).toContain('SUMMARY:Crestview: Sound\\, Traditional');
		expect(ics).toMatch(/DTSTART;TZID=America\/New_York:20261122T\d{6}/);
		expect(ics).toContain('DTSTAMP:20261121T150000Z');
		expect(ics).not.toMatch(/Morgan|Robin|Jordan|Lee|Riley|@example\.com/);
	});

	it('adds the shoots the person holds a spot on, and never anyone else', async () => {
		const made = await createShoot(
			db,
			{
				title: 'Advent concert',
				date: '2026-12-06',
				start: '16:30',
				endTime: '18:00',
				place: 'Sanctuary',
				kind: 'photo',
				needs: 2,
				brief: ''
			},
			'Pat'
		);
		if (!made.ok) throw new Error(made.problem);
		await claimShoot(db, made.shoot.id, 'Pat', null, TODAY);
		await claimShoot(db, made.shoot.id, 'Morgan', null, TODAY);
		const other = await createShoot(
			db,
			{
				title: 'Choir day',
				date: '2026-12-13',
				start: '10:00',
				place: '',
				kind: 'video',
				needs: 1,
				brief: ''
			},
			'Pat'
		);
		if (!other.ok) throw new Error(other.problem);
		await claimShoot(db, other.shoot.id, 'Morgan', null, TODAY);
		const ics = (await buildFeed(db, 'Pat', TODAY, new Date(NOW)))!;
		expect(ics).toContain('SUMMARY:Crestview: Shoot (photo)\\, Advent concert');
		expect(ics).toContain('DTSTART;TZID=America/New_York:20261206T163000');
		expect(ics).toContain('DTEND;TZID=America/New_York:20261206T180000');
		expect(ics).toContain('LOCATION:Sanctuary');
		expect(ics).not.toContain('Choir day');
		expect(ics).not.toContain('Morgan');
		expect(ics.split('BEGIN:VEVENT').length - 1).toBe(ics.split('END:VEVENT').length - 1);
	});

	it('adds the events the person holds a place on: own roles, no notes, nobody else', async () => {
		const made = await saveEvent(
			db,
			null,
			{
				team: 'av',
				title: 'Christmas Eve',
				date: '2026-12-24',
				start: '18:00',
				endTime: null,
				place: 'Sanctuary',
				notes: 'Morgan brings the spare cable',
				roles: [
					{ id: '', name: 'Camera', needs: 2, jobKey: null },
					{ id: '', name: 'Lights', needs: 1, jobKey: null }
				]
			},
			'Jordan'
		);
		if (!made.ok) throw new Error(made.problem);
		const [camera, lights] = made.event.roles;
		await assignPlace(db, made.event.id, camera.id, 'Pat', 'Jordan', TODAY);
		await assignPlace(db, made.event.id, lights.id, 'Morgan', 'Jordan', TODAY);
		const ics = (await buildFeed(db, 'Pat', TODAY, new Date(NOW)))!;
		expect(ics).toContain('SUMMARY:Crestview: Christmas Eve (Camera)');
		expect(ics).toContain('DTSTART;TZID=America/New_York:20261224T180000');
		expect(ics).toContain('DTEND;TZID=America/New_York:20261224T200000');
		expect(ics).not.toContain('Morgan');
		expect(ics).not.toContain('Lights');
		const other = (await buildFeed(db, 'Sam', TODAY, new Date(NOW))) ?? '';
		expect(other).not.toContain('Christmas Eve');
	});

	it('is null for a name not on the Roster', async () => {
		expect(await buildFeed(db, 'Nobody', TODAY)).toBeNull();
	});
});

describe('one thing as a file ("Add just this one")', () => {
	it('is a whole calendar for a spot the person holds, and nothing for anyone else', async () => {
		const made = await createShoot(
			db,
			{
				title: 'Advent concert',
				date: '2026-12-06',
				start: '16:30',
				place: 'Sanctuary',
				kind: 'photo',
				needs: 2,
				brief: ''
			},
			'Pat'
		);
		if (!made.ok) throw new Error(made.problem);
		await claimShoot(db, made.shoot.id, 'Pat', null, TODAY);
		await claimShoot(db, made.shoot.id, 'Morgan', null, TODAY);
		const shoot = (await getShoot(db, made.shoot.id))!;
		const ics = oneEventCalendar((stamp) => shootEvent(shoot, 'Pat', stamp), new Date(NOW))!;
		expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
		expect(ics).toContain('BEGIN:VTIMEZONE');
		expect(ics.split('BEGIN:VEVENT').length - 1).toBe(1);
		expect(ics).toContain('Advent concert');
		expect(ics).not.toContain('Morgan');
		// Someone with no spot gets no file (the route answers 404).
		expect(oneEventCalendar((stamp) => shootEvent(shoot, 'Jordan', stamp))).toBeNull();
	});
});
