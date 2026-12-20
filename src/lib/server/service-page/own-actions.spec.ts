// The service page's own-part actions over the real migrations (node:sqlite): each one answers for
// the signed-in person only, refuses a day that has gone, and refuses a guardian looking at a
// child's hub without writing anything. Placeholder names only.
import { beforeAll, describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { serviceKey } from '#lib/band.js';
import { ensureBandServices, setBandMember, setBandSlot } from '../band-rota';
import { saveRehearsal } from '../band-rehearsal';
import { saveSetlistRow } from '../band-setlist';
import { putOnChoir } from '../choir';
import { memoryD1 } from '../d1-sqlite.testutil';
import { servicesInRange } from '../db';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import { loadYourPart } from './your-part';
import type { ServiceDay, ServiceViewer } from './context';

// `cloudflare:workers` reads its env from this global when own-actions loads.
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env: { DB: null }
};
type Own = typeof import('./own-actions');
let own: Own;
beforeAll(async () => {
	own = await import('./own-actions');
});

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';
const AFTER = '2026-12-07';
const KEY = serviceKey(SUNDAY, 'cont');

const who = (rota: string, over: Partial<import('./own-actions').OwnWho> = {}) => ({
	rota,
	person: rota,
	acting: false,
	...over
});

async function ready() {
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn'])
		s.people.push({ ...s.people[0], rota, full: `${rota} Example`, status: 'On rota' });
	const db = memoryD1();
	await seedRota(db, s);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Bailey', 'Quinn'])
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
	await ensureBandServices(db, '2026-11-20', '2027-01-31', 'Pat');
	await setBandSlot(db, {
		serviceKey: KEY,
		positionId: 'drums',
		seat: 1,
		person: 'Bailey',
		expected: '',
		by: 'Pat'
	});
	await saveRehearsal(db, {
		serviceKey: KEY,
		input: { date: '2026-12-03', time: '19:00', place: 'Main Sanctuary', note: '' },
		by: 'Pat'
	});
	await saveSetlistRow(db, {
		serviceKey: KEY,
		title: 'Song One',
		songKey: 'G',
		bpm: '',
		chartUrl: '',
		recordingUrl: '',
		by: 'Pat'
	});
	await putOnChoir(db, { person: 'Bailey', salt: 'test-salt-not-real', by: 'Pat' });
	return db;
}

const count = (db: ReturnType<typeof memoryD1>, sql: string, ...args: string[]) =>
	(db.raw.prepare(sql).get(...args) as { n: number }).n;

describe('answering for yourself, on the rota', () => {
	it('stores a yes for the signed-in person only, and takes it back', async () => {
		const db = await ready();
		const r = await own.answerRota(db, who('Lee'), { id: SUNDAY, on: true }, TODAY);
		expect(r.ok).toBe(true);
		expect(count(db, `SELECT COUNT(*) AS n FROM confirmations WHERE person = 'Lee'`)).toBe(1);
		expect(count(db, `SELECT COUNT(*) AS n FROM confirmations WHERE person <> 'Lee'`)).toBe(0);
		const back = await own.answerRota(db, who('Lee'), { id: SUNDAY, on: false }, TODAY);
		expect(back.ok).toBe(true);
		expect(count(db, `SELECT COUNT(*) AS n FROM confirmations`)).toBe(0);
	});

	it('cannot answer for someone who holds no job that day: there is no person field to send', async () => {
		const db = await ready();
		// Quinn holds no job on the rota that day: the function has no way to name anybody else.
		const r = await own.answerRota(db, who('Quinn'), { id: SUNDAY, on: true }, TODAY);
		expect(r.ok).toBe(false);
		expect(count(db, `SELECT COUNT(*) AS n FROM confirmations`)).toBe(0);
		const off = await own.answerRota(
			db,
			who('', { person: 'guest:x' }),
			{ id: SUNDAY, on: true },
			TODAY
		);
		expect(off).toMatchObject({ ok: false, status: 403 });
	});

	it('refuses a day that has gone, to answer and to take back', async () => {
		const db = await ready();
		await own.answerRota(db, who('Lee'), { id: SUNDAY, on: true }, TODAY);
		for (const on of [true, false]) {
			const r = await own.answerRota(db, who('Lee'), { id: SUNDAY, on }, AFTER);
			expect(r).toMatchObject({ ok: false, status: 409 });
		}
		// The yes already stored is left as it was.
		expect(count(db, `SELECT COUNT(*) AS n FROM confirmations WHERE person = 'Lee'`)).toBe(1);
	});

	it('refuses a guardian looking at a child hub, and writes nothing', async () => {
		const db = await ready();
		const r = await own.answerRota(
			db,
			who('Lee', { acting: true }),
			{ id: SUNDAY, on: true },
			TODAY
		);
		expect(r).toMatchObject({ ok: false, status: 403 });
		expect(count(db, `SELECT COUNT(*) AS n FROM confirmations`)).toBe(0);
	});

	it("'I can't make it' is refused for a guardian and for a day that has gone before it reaches the rota", async () => {
		const db = await ready();
		const deps = { db } as never;
		expect(
			await own.cantMakeRota(deps, who('Lee', { acting: true }), { id: SUNDAY, note: '' }, TODAY)
		).toMatchObject({ ok: false, status: 403 });
		expect(await own.cantMakeRota(deps, who('Lee'), { id: SUNDAY, note: '' }, AFTER)).toMatchObject(
			{ ok: false, status: 409 }
		);
		expect(count(db, `SELECT COUNT(*) AS n FROM declines`)).toBe(0);
	});
});

describe('answering for yourself, in the band and choir', () => {
	it("says yes and can't for the seat the person holds, and nobody else's", async () => {
		const db = await ready();
		const yes = await own.answerSeat(
			db,
			who('Bailey'),
			{ serviceKey: KEY, kind: 'confirm', on: true },
			TODAY
		);
		expect(yes.ok).toBe(true);
		expect(
			count(
				db,
				`SELECT COUNT(*) AS n FROM band_confirmations WHERE rota = 'Bailey' AND archived_at IS NULL`
			)
		).toBe(1);
		// Quinn holds no seat on the service: refused, nothing stored for them.
		const other = await own.answerSeat(
			db,
			who('Quinn'),
			{ serviceKey: KEY, kind: 'confirm', on: true },
			TODAY
		);
		expect(other).toMatchObject({ ok: false, status: 409 });
		expect(count(db, `SELECT COUNT(*) AS n FROM band_confirmations WHERE rota = 'Quinn'`)).toBe(0);
		const cant = await own.answerSeat(
			db,
			who('Bailey'),
			{ serviceKey: KEY, kind: 'decline', on: true },
			TODAY
		);
		expect(cant.ok).toBe(true);
		expect(
			count(
				db,
				`SELECT COUNT(*) AS n FROM band_declines WHERE rota = 'Bailey' AND archived_at IS NULL`
			)
		).toBe(1);
	});

	it('answers a rehearsal, learned and a key for the signed-in person only', async () => {
		const db = await ready();
		const b = who('Bailey');
		expect(
			(await own.answerRehearsalOwn(db, b, { serviceKey: KEY, answer: 'yes' }, TODAY)).ok
		).toBe(true);
		expect(
			(await own.answerRehearsalOwn(db, who('Quinn'), { serviceKey: KEY, answer: 'yes' }, TODAY)).ok
		).toBe(false);
		expect((await own.learnedOwn(db, b, { serviceKey: KEY, on: true }, TODAY)).ok).toBe(true);
		expect((await own.learnedOwn(db, who('Quinn'), { serviceKey: KEY, on: true }, TODAY)).ok).toBe(
			false
		);
		const song = db.raw.prepare(`SELECT id FROM band_setlist`).get() as { id: number };
		expect((await own.songKeyOwn(db, b, { id: song.id, songKey: 'A' }, TODAY)).ok).toBe(true);
		expect(await own.songKeyOwn(db, b, { id: song.id, songKey: 'nope' }, TODAY)).toMatchObject({
			ok: false,
			status: 400
		});
		expect(count(db, `SELECT COUNT(*) AS n FROM band_singer_keys WHERE rota <> 'Bailey'`)).toBe(0);
		expect(
			count(db, `SELECT COUNT(*) AS n FROM band_rehearsal_answers WHERE rota <> 'Bailey'`)
		).toBe(0);
	});

	it('answers the choir only for someone on its list', async () => {
		const db = await ready();
		expect(
			(await own.answerChoir(db, who('Bailey'), { date: SUNDAY, answer: 'no' }, TODAY)).ok
		).toBe(true);
		expect(
			(await own.answerChoir(db, who('Quinn'), { date: SUNDAY, answer: 'yes' }, TODAY)).ok
		).toBe(false);
		expect(count(db, `SELECT COUNT(*) AS n FROM choir_sundays WHERE person <> 'Bailey'`)).toBe(0);
	});

	it('refuses every one of them on a day that has gone', async () => {
		const db = await ready();
		const b = who('Bailey');
		const song = db.raw.prepare(`SELECT id FROM band_setlist`).get() as { id: number };
		const all = [
			await own.answerSeat(db, b, { serviceKey: KEY, kind: 'confirm', on: true }, AFTER),
			await own.answerSeat(db, b, { serviceKey: KEY, kind: 'decline', on: true }, AFTER),
			await own.answerRehearsalOwn(db, b, { serviceKey: KEY, answer: 'yes' }, AFTER),
			await own.learnedOwn(db, b, { serviceKey: KEY, on: true }, AFTER),
			await own.songKeyOwn(db, b, { id: song.id, songKey: 'A' }, AFTER),
			await own.answerChoir(db, b, { date: SUNDAY, answer: 'yes' }, AFTER)
		];
		for (const r of all) expect(r).toMatchObject({ ok: false, status: 409 });
		expect(count(db, `SELECT COUNT(*) AS n FROM band_confirmations`)).toBe(0);
		expect(count(db, `SELECT COUNT(*) AS n FROM choir_sundays`)).toBe(0);
	});

	it('refuses every one of them for a guardian, and writes nothing', async () => {
		const db = await ready();
		const g = who('Bailey', { acting: true });
		const song = db.raw.prepare(`SELECT id FROM band_setlist`).get() as { id: number };
		const all = [
			await own.answerSeat(db, g, { serviceKey: KEY, kind: 'confirm', on: true }, TODAY),
			await own.answerRehearsalOwn(db, g, { serviceKey: KEY, answer: 'yes' }, TODAY),
			await own.learnedOwn(db, g, { serviceKey: KEY, on: true }, TODAY),
			await own.songKeyOwn(db, g, { id: song.id, songKey: 'A' }, TODAY),
			await own.answerChoir(db, g, { date: SUNDAY, answer: 'yes' }, TODAY)
		];
		for (const r of all) expect(r).toMatchObject({ ok: false, status: 403 });
		expect(count(db, `SELECT COUNT(*) AS n FROM band_confirmations`)).toBe(0);
		expect(count(db, `SELECT COUNT(*) AS n FROM band_rehearsal_answers`)).toBe(0);
		expect(count(db, `SELECT COUNT(*) AS n FROM band_prep`)).toBe(0);
		expect(count(db, `SELECT COUNT(*) AS n FROM choir_sundays`)).toBe(0);
	});
});

describe('what the sheet shows', () => {
	const viewer = (over: Partial<ServiceViewer>): ServiceViewer => ({
		roles: ['volunteer', 'av:member'],
		rota: 'Lee',
		person: 'Lee',
		acting: false,
		...over
	});
	const day = async (db: ReturnType<typeof memoryD1>, today = TODAY): Promise<ServiceDay> => ({
		date: SUNDAY,
		today,
		rows: await servicesInRange(db, SUNDAY, SUNDAY),
		team: 'av'
	});

	it("holds the person's own jobs, seat, rehearsal answer, songs and choir answer, and no one else's", async () => {
		const db = await ready();
		await own.answerRota(db, who('Lee'), { id: SUNDAY, on: true }, TODAY);
		const lee = await loadYourPart(db, viewer({}), await day(db));
		expect(lee.rota).toHaveLength(1);
		expect(lee.rota[0]).toMatchObject({ id: SUNDAY, confirmed: true });
		expect(lee.rota[0].jobs.map((j) => j.job)).toContain('Sound');
		expect(lee.seats).toEqual([]);
		expect(lee.choir).toBeNull();

		await own.answerRehearsalOwn(db, who('Bailey'), { serviceKey: KEY, answer: 'yes' }, TODAY);
		const bailey = await loadYourPart(
			db,
			viewer({ roles: ['worship:member'], rota: 'Bailey', person: 'Bailey' }),
			await day(db)
		);
		expect(bailey.rota).toEqual([]);
		expect(bailey.seats).toHaveLength(1);
		expect(bailey.seats[0].rehearsal?.answer).toBe('yes');
		expect(bailey.seats[0].songs.map((s) => s.title)).toEqual(['Song One']);
		expect(bailey.choir).toEqual({ answer: '' });
		// Lee's own yes and name are nowhere in Bailey's data.
		expect(JSON.stringify(bailey)).not.toContain('Lee');
	});

	it('offers someone free that day the open jobs they are trained for, and nobody else', async () => {
		const db = await ready();
		const on = '2027-01-03';
		const at = async (over: Partial<ServiceViewer>, date = on, today = TODAY) =>
			(
				await loadYourPart(db, viewer(over), {
					date,
					today,
					rows: await servicesInRange(db, date, date),
					team: 'av'
				})
			).open.map((j) => `${j.date} ${j.job}`);
		const riley = { rota: 'Riley', person: 'Riley' };
		expect(await at(riley)).toEqual([`${on} Sound`]);
		// Only that date's, never on a child's hub, a day gone or past the weeks they are offered.
		expect(await at(riley, '2026-12-27')).toEqual([]);
		expect(await at({ ...riley, acting: true })).toEqual([]);
		expect(await at(riley, on, '2027-01-04')).toEqual([]);
		expect(await at(riley, on, '2026-10-01')).toEqual([]);
		// Lee is on the rota that Sunday; a guest off the rota is never offered one.
		expect(await at({ person: 'guest:abc' })).toEqual([]);
		expect(await at({}, SUNDAY)).toEqual([]);
	});

	it('marks a gone day and a guardian so the sheet only reads', async () => {
		const db = await ready();
		expect((await loadYourPart(db, viewer({}), await day(db, AFTER))).past).toBe(true);
		expect((await loadYourPart(db, viewer({ acting: true }), await day(db))).acting).toBe(true);
	});
});
