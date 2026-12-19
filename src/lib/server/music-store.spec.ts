// Music files (docs/FEATURE-RULES.md "Music files") over the real migrations: what is taken, that a
// place never stays in a file, who may open one, that adding music tells nobody and writes no
// order, and what happens to it when an order is started again. Invented songs, made-up files and
// placeholder people only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import type { ServiceItem } from '#lib/service-order.js';
import { editorKey } from '#lib/service-order-edit.js';
import { cleanLink, guessLabel, guessPart, musicHref, songKeysOf } from '#lib/music.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { ensureBandServices, listBandServices, setBandMember, setBandSlot } from './band-rota';
import { putOnChoir } from './choir';
import { servicesInRange } from './db';
import { gpsJpeg } from './gps-jpeg.testutil';
import { saveHubSettings } from './hub-settings';
import {
	fakeBucket,
	fakeM4a,
	fakeMp3,
	fakePdf,
	fakeWav,
	PLACE,
	says,
	SOUND
} from './music-files.testutil';
import {
	addMusicFile,
	addMusicLink,
	mayOpenMusic,
	musicOffers,
	musicOn,
	musicPlace,
	musicResponse,
	musicType,
	putMusicBack,
	retireMusic,
	takeMusicOff,
	useMusicAgain,
	type MusicReader
} from './music-store';
import { getServiceOrder } from './service-orders';
import { applyOrderAction } from './service-page/order-actions';
import { applyMusicAction } from './service-page/music-actions';
import { orderPart } from './service-page/order';

const SUNDAY = '2026-12-06';
const NEXT = '2026-12-13';
const TODAY = '2026-12-01';
const NOW = new Date('2026-12-01T15:00:00Z');
const LEAD: AnyRole[] = ['worship:lead'];

let db: ReturnType<typeof memoryD1>;
let store: ReturnType<typeof fakeBucket>;
const T = { date: SUNDAY, serviceId: '', service: 'Traditional' };

const song = (id: string, title: string, over: Partial<ServiceItem> = {}): ServiceItem =>
	({
		id,
		section: 'Gathering',
		title,
		kind: 'song',
		who: 'Jordan',
		length: 240,
		notes: {},
		cues: {},
		songId: null,
		songKey: 'G',
		setlistId: null,
		...over
	}) as ServiceItem;
const ONE = 'o000000000001';
const TWO = 'o000000000002';

const press = async (i: object, at = T) => {
	const row = await getServiceOrder(db, at.serviceId, at.service);
	const r = await applyOrderAction(
		db,
		LEAD,
		'Pat',
		{ version: row?.version ?? 0, ...at, ...i } as never,
		{ today: TODAY, now: NOW, person: 'Pat' }
	);
	if (!r.ok) throw new Error(r.message);
	return r;
};
async function order(items: ServiceItem[], shown: boolean, at = T) {
	await press({ kind: 'start', source: 'usual' }, at);
	await press({ kind: 'save', items }, at);
	if (shown) await press({ kind: 'share' }, at);
}
const placeOf = async (itemId: string, at = T) => {
	const p = await musicPlace(db, { ...at, itemId });
	if (!p) throw new Error('no place');
	return p;
};
async function add(itemId: string, bytes = fakePdf(), at = T, name = 'chart.pdf') {
	const r = await addMusicFile(
		db,
		store.bucket,
		await placeOf(itemId, at),
		{ label: 'chart', part: '', songKey: 'G', bytes, name },
		'Pat'
	);
	if (!r.ok) throw new Error(r.message);
	return r.id;
}
const who = (roles: AnyRole[], person = 'Sam', over: Partial<MusicReader> = {}): MusicReader => ({
	roles,
	person,
	acting: false,
	...over
});
const onPage = async (draft: boolean, at = T) =>
	(await musicOn(db, await servicesInRange(db, at.date, at.date), draft)).get(
		editorKey(at.serviceId, at.service)
	)!;

beforeEach(async () => {
	db = memoryD1();
	store = fakeBucket();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	T.serviceId = (await servicesInRange(db, SUNDAY, SUNDAY))[0].id;
});

describe('what is taken, and what is taken out', () => {
	it('knows a file by its bytes, not its name', async () => {
		expect(await musicType(fakePdf())).toEqual({ type: 'application/pdf' });
		expect(await musicType(fakeM4a())).toEqual({ type: 'audio/mp4' });
		expect(await musicType(fakeMp3())).toEqual({ type: 'audio/mpeg' });
		expect(await musicType(fakeWav())).toEqual({ type: 'audio/wav' });
		expect(await musicType(fakeM4a('vide'))).toHaveProperty('problem');
		expect(await musicType(fakeM4a('soun', 'qt  '))).toHaveProperty('problem');
		expect(await musicType(new TextEncoder().encode('<html>hi</html>'))).toHaveProperty('problem');
		expect(await musicType(new Uint8Array(0))).toHaveProperty('problem');
	});

	it('keeps no place in a recording or a picture, and leaves the sound alone', async () => {
		await order([song(ONE, 'Song One')], false);
		for (const [bytes, sound] of [
			[fakeM4a(), true],
			[fakeMp3(), true],
			[fakeWav(), true],
			[gpsJpeg(), false]
		] as const) {
			const mark = sound ? PLACE : 'FAKEGPS';
			expect(says(bytes, mark)).toBe(true);
			const id = await add(ONE, bytes.slice(), T, `${PLACE}.m4a`);
			const [, kept] = [...store.files].find(([k]) => k.includes(id))!;
			expect(says(kept, mark)).toBe(false);
			if (sound) expect(says(kept, SOUND)).toBe(true);
			expect(await musicType(new Uint8Array(kept))).not.toHaveProperty('problem');
		}
		// A voice memo is named after where it was made: that name is not kept either.
		const rows = db.raw.prepare('SELECT * FROM music_files').all();
		expect(JSON.stringify(rows)).not.toContain('FAKE-PLACE');
	});
});

describe('who may open a file', () => {
	it('opens for the worship team once the order is shown, never for a volunteer with no reason', async () => {
		await order([song(ONE, 'Song One')], false);
		const id = await add(ONE);
		const lead = who(LEAD, 'Pat');
		const member = who(['worship:member'], 'Alex');
		expect(await mayOpenMusic(db, lead, id)).toMatchObject({ id, type: 'application/pdf' });
		expect(await mayOpenMusic(db, member, id)).toBeNull();
		await press({ kind: 'share' });
		expect(await mayOpenMusic(db, member, id)).toMatchObject({ id });
		for (const roles of [
			['volunteer'],
			['guest'],
			['creative:lead'],
			['editor'],
			['viewer'],
			[]
		] as AnyRole[][])
			expect(await mayOpenMusic(db, who(roles), id)).toBeNull();
		expect(await mayOpenMusic(db, lead, 'not-a-file')).toBeNull();
	});

	it('closes again when the song is taken off', async () => {
		await order([song(ONE, 'Song One')], true);
		const id = await add(ONE);
		const member = who(['worship:member']);
		const [{ useId }] = (await onPage(false)).items[ONE];
		await takeMusicOff(db, [T.serviceId], useId, 'Pat');
		expect(await mayOpenMusic(db, member, id)).toBeNull();
		await putMusicBack(db, [T.serviceId], useId);
		expect(await mayOpenMusic(db, member, id)).not.toBeNull();
	});

	it('opens for the choir and for a band seat on that service only, and for their guardian', async () => {
		await order([song(ONE, 'Song One')], true);
		const cont = { ...T, service: 'Contemporary' };
		await order([song(TWO, 'Song Two')], true, cont);
		const trad = await add(ONE);
		const other = await add(TWO, fakePdf(), cont);
		const singer = who(['volunteer'], 'Morgan');
		expect(await mayOpenMusic(db, singer, trad)).toBeNull();
		await putOnChoir(db, { person: 'Morgan', salt: 's', by: 'Pat' });
		expect(await mayOpenMusic(db, singer, trad)).not.toBeNull();
		expect(await mayOpenMusic(db, singer, other)).toBeNull();

		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		await setBandMember(db, { rota: 'Riley', on: true, expected: false, by: 'Pat' });
		await ensureBandServices(db, SUNDAY, SUNDAY, 'Pat');
		const band = (await listBandServices(db, SUNDAY, SUNDAY)).find((b) => b.kind === 'cont')!;
		await setBandSlot(db, {
			serviceKey: band.key,
			positionId: 'keys',
			seat: band.seats.find((s) => s.positionId === 'keys')!.seat,
			person: 'Riley',
			expected: '',
			by: 'Pat'
		});
		const player = who(['volunteer'], 'Riley');
		expect(await mayOpenMusic(db, player, other)).not.toBeNull();
		expect(await mayOpenMusic(db, player, trad)).toBeNull();

		const parent = who(['guest'], 'guest:g1', { email: 'parent@example.org' });
		expect(await mayOpenMusic(db, parent, other)).toBeNull();
		db.raw
			.prepare(
				`INSERT INTO guardian_links (guardian_rota, guardian_email, child, state, asked_name, jobs, asked_by, asked_at)
				 VALUES ('', 'parent@example.org', 'Riley', 'linked', 'Riley', '', 'test', ?)`
			)
			.run(NOW.toISOString());
		expect(await mayOpenMusic(db, parent, other)).not.toBeNull();
		expect(await mayOpenMusic(db, parent, trad)).toBeNull();
	});

	it('gives the page only the music of services this person may open, and drafts to leaders', async () => {
		await order([song(ONE, 'Song One')], false);
		await add(ONE);
		const rows = await servicesInRange(db, SUNDAY, SUNDAY);
		const part = async (roles: AnyRole[]) =>
			(await orderPart(
				db,
				{ roles, rota: 'Sam', person: 'Sam', acting: false },
				{ date: SUNDAY, today: TODAY, rows, team: null }
			))!;
		const key = editorKey(T.serviceId, T.service);
		expect((await part(LEAD)).music[key].items[ONE]).toHaveLength(1);
		expect((await part(['worship:member'])).music[key].items[ONE]).toBeUndefined();
		expect((await part(['volunteer'])).music).toEqual({});
		await press({ kind: 'share' });
		expect((await part(['worship:member'])).music[key].items[ONE]).toHaveLength(1);
		const av = await part(['volunteer']);
		expect(av.music).toEqual({});
		expect(av.musicSends).toEqual({});
	});

	it('answers privately, in parts, and is never a page in a search engine', async () => {
		await order([song(ONE, 'Song One')], false);
		const id = await add(ONE);
		const file = (await mayOpenMusic(db, who(LEAD), id))!;
		const whole = (await musicResponse(store.bucket, file, { range: null, download: false }))!;
		expect(whole.status).toBe(200);
		expect(whole.headers.get('cache-control')).toBe('private, no-cache');
		expect(whole.headers.get('x-robots-tag')).toBe('noindex');
		expect(whole.headers.get('content-disposition')).toMatch(/^inline/);
		const part = (await musicResponse(store.bucket, file, { range: 'bytes=0-1', download: true }))!;
		expect(part.status).toBe(206);
		expect(part.headers.get('content-disposition')).toMatch(/^attachment/);
		// Outside /my and /wiki: the service worker keeps those for offline use.
		expect(musicHref(id)).toBe(`/music-file/${id}`);
	});
});

describe('adding music changes nothing else', () => {
	it('writes no order, no history, no alert and no email', async () => {
		await order([song(ONE, 'Song One')], true);
		const count = (t: string) =>
			(db.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
		const tables = [
			'service_order_history',
			'service_order_alerts',
			'service_order_sends',
			'music_sends',
			'hub_mail'
		].filter((t) =>
			db.raw.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(t)
		);
		expect(tables).toContain('service_order_alerts');
		const before = {
			order: await getServiceOrder(db, T.serviceId, T.service),
			n: tables.map(count)
		};
		const id = await add(ONE);
		const p = await placeOf(ONE);
		await addMusicLink(
			db,
			p,
			{ label: 'recording', part: '', songKey: '', url: 'https://example.com/a' },
			'Pat'
		);
		await applyMusicAction(
			db,
			{},
			LEAD,
			'Pat',
			'change',
			{ ...T, id, label: 'lead', part: 'Alto' },
			{
				today: TODAY,
				now: NOW
			}
		);
		expect((await onPage(false)).items[ONE]).toMatchObject([
			{ label: 'lead', part: 'Alto' },
			{ kind: 'link', url: 'https://example.com/a' }
		]);
		expect({
			order: await getServiceOrder(db, T.serviceId, T.service),
			n: tables.map(count)
		}).toEqual(before);
	});

	it('is for worship.manage, on a date to come, and never through an item that is not there', async () => {
		await order([song(ONE, 'Song One')], true);
		const link = { ...T, itemId: ONE, label: 'chart', url: 'example.com/a' };
		const go = (roles: AnyRole[], f: object, today = TODAY) =>
			applyMusicAction(db, {}, roles, 'Pat', 'link', { ...link, ...f }, { today, now: NOW });
		for (const roles of [['volunteer'], ['worship:member'], ['pastor']] as AnyRole[][])
			expect(await go(roles, {})).toMatchObject({ ok: false, status: 404 });
		expect(await go(LEAD, {}, '2026-12-07')).toMatchObject({ ok: false, status: 404 });
		expect(await go(LEAD, { itemId: 'nope' })).toMatchObject({ ok: false, status: 409 });
		expect(await go(LEAD, { url: 'javascript:alert(1)' })).toMatchObject({
			ok: false,
			status: 400
		});
		expect(await go(LEAD, {})).toMatchObject({ ok: true });
	});
});

describe('the file stays with its song', () => {
	const at = { ...T, date: NEXT };
	beforeEach(async () => {
		at.serviceId = (await servicesInRange(db, NEXT, NEXT))[0].id;
	});

	it('is offered the next time the song is picked, and used only when a leader says so', async () => {
		await order([song(ONE, 'Song One')], true);
		const id = await add(ONE);
		await order([song(TWO, 'song one (Key of A)'), song(ONE, 'Another Song')], true, at);
		const p = await placeOf(TWO, at);
		expect(await musicOffers(db, p)).toMatchObject([{ id, last: SUNDAY }]);
		expect(await musicOffers(db, await placeOf(ONE, at))).toEqual([]);
		expect((await onPage(true, at)).items).toEqual({});
		expect(await useMusicAgain(db, p, [id, 'not-this-one'], 'Pat')).toBe(1);
		expect((await onPage(false, at)).items[TWO]).toMatchObject([{ id, forSong: '' }]);
		expect(await musicOffers(db, p)).toEqual([]);
	});

	it('is not offered once a leader says not to', async () => {
		await order([song(ONE, 'Song One')], true);
		const id = await add(ONE);
		await order([song(TWO, 'Song One')], true, at);
		await retireMusic(db, id, 'Pat');
		expect(await musicOffers(db, await placeOf(TWO, at))).toEqual([]);
		expect((await onPage(false)).items[ONE]).toHaveLength(1);
	});

	it('comes off when the order is started again, so the next song does not wear it', async () => {
		await order([song(ONE, 'Song One')], true);
		const id = await add(ONE);
		await press({ kind: 'restart' });
		await press({ kind: 'start', source: 'usual' });
		await press({ kind: 'save', items: [song(ONE, 'A Different Song')] });
		expect((await onPage(true)).items).toEqual({});
		expect(await mayOpenMusic(db, who(['worship:member']), id)).toBeNull();
		await press({ kind: 'save', items: [song(ONE, 'Song One')] });
		expect(await musicOffers(db, await placeOf(ONE))).toMatchObject([{ id }]);
	});

	it('belongs to the same song in both services of a day', async () => {
		const cont = { ...T, service: 'Contemporary' };
		await order([song(ONE, 'Song One', { twin: 'tw1' })], true);
		await order([song(TWO, 'Song One', { twin: 'tw1' })], true, cont);
		const id = await add(ONE);
		expect((await onPage(false, cont)).items[TWO]).toMatchObject([{ id }]);
		// Starting the first again leaves it on the other.
		await press({ kind: 'restart' });
		expect((await onPage(false, cont)).items[TWO]).toMatchObject([{ id }]);
	});
});

describe('names, parts and links', () => {
	it('matches one song however it is written', () => {
		expect(songKeysOf('Song One (Key of G)')).toEqual(songKeysOf('song one'));
		expect(songKeysOf('Song One / Song Two')).toHaveLength(2);
		expect(songKeysOf('')).toEqual([]);
	});
	it('guesses what a picked file is', () => {
		expect(guessLabel('New Recording 4.m4a')).toBe('recording');
		expect(guessLabel('song-one-lyrics.pdf')).toBe('lyrics');
		expect(guessPart('song_one_alto.m4a')).toBe('Alto');
		expect(guessPart('song.m4a')).toBe('');
	});
	it('takes web addresses only', () => {
		expect(cleanLink('example.com/song')).toBe('https://example.com/song');
		for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'song', 'file:///c:/x', ''])
			expect(cleanLink(bad)).toBeNull();
	});
});
