// What a leader does on the service page without leaving it, over the real migrations (node:sqlite):
// how many of a job are needed on one date (`needed`, AV and the band), several people put on at once
// (`putOn`), who said no (only to that team's own leader), and the shoots section's part and actions.
// Each is refused for another team's leader, refused when the page is out of date, and undone by the
// same write the other way round. Placeholder names only; nothing is sent anywhere.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../../fixtures/snapshot.json';
import { serviceKey } from '#lib/band.js';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from '../d1-sqlite.testutil';
import { servicesInRange, withTeamSeats } from '../db';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import { refreshMirror } from '../sync';
import type { EditDeps } from '../admin-actions';
import type { ServiceDay, ServiceViewer } from './context';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { ensureBandServices, listBandServices, setBandMember, setBandSlot } =
	await import('../band-rota');
const { setBandDecline } = await import('../band-member');
const { loadCatalog } = await import('../catalog');
const { leadPart } = await import('./lead');
const { leadActionsWith } = await import('./lead-actions');
const { shootsActionsWith } = await import('./shoots-actions');
const { shootsPart } = await import('./shoots');
const { claimShoot, createShoot } = await import('../shoots');
const { setShotTick } = await import('../shot-ticks');
const { allShots, parseShotList } = await import('#lib/shot-list.js');

const R: Record<string, AnyRole[]> = {
	av: rolesOf('coordinator'),
	creative: rolesOf('volunteer', [], ['creative:member', 'creative:lead']),
	member: rolesOf('volunteer', [], ['creative:member']),
	worship: rolesOf('volunteer', [], ['worship:member', 'worship:lead']),
	admin: rolesOf('admin'),
	volunteer: rolesOf('volunteer')
};

type Out = { status?: number; data?: Record<string, unknown> } & Record<string, unknown>;
async function run(
	name: string,
	who: keyof typeof R,
	fields: Record<string, string>,
	{ rota = 'Pat', date = SUNDAY, today = TODAY } = {}
): Promise<Out> {
	const deps = (): EditDeps => ({
		env: { DB: env.DB } as never,
		db: env.DB as unknown as D1Database,
		refresh: () => refreshMirror({ DB: env.DB } as never, { force: true, who: 'test' })
	});
	const actions = {
		...leadActionsWith(deps, () => today),
		...shootsActionsWith(() => today)
	} as unknown as Record<string, (e: unknown) => Promise<Out>>;
	const url = new URL(`https://hub.example/my/schedule/${date}`);
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	const roles = R[who];
	const locals = {
		user: { id: `u-${rota}`, email: 'pat@example.org', name: rota },
		rota,
		role: who === 'admin' ? 'admin' : who === 'av' ? 'coordinator' : 'volunteer',
		roles,
		shared: false,
		onRota: true
	};
	try {
		return await actions[name]({
			request: new Request(url, { method: 'POST', body }),
			locals,
			url
		});
	} catch (e) {
		if (isRedirect(e) || isHttpError(e)) return { status: e.status };
		throw e;
	}
}

const viewer = (who: keyof typeof R, rota = 'Pat'): ServiceViewer => ({
	roles: R[who],
	rota,
	person: rota,
	acting: false
});
async function day(date = SUNDAY, today = TODAY): Promise<ServiceDay> {
	return { date, today, rows: await servicesInRange(env.DB, date, date), team: 'av' };
}
const lead = async (who: keyof typeof R) => (await leadPart(env.DB, viewer(who), await day()))!;
const row = async () =>
	(await withTeamSeats(env.DB, await servicesInRange(env.DB, SUNDAY, SUNDAY)))[0];

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T15:00:00Z`) });
	const db = memoryD1();
	env.DB = db;
	const snap = structuredClone(fixture) as Snapshot;
	snap.training.find((x) => x.name === 'Jamie Example')!.pro = 'Trained';
	await seedRota(db, snap);
	await loadCatalog(db);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Sam', 'Casey'])
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
	await ensureBandServices(db, '2026-11-20', '2027-01-31', 'Pat');
});
afterEach(() => vi.useRealTimers());

describe('how many of a rota job are needed', () => {
	const pro = { team: 'av', id: SUNDAY, part: 'trad', job: 'pro' };
	const proSeats = async () =>
		Object.values((await lead('av')).seats).filter((s) => /^(tradPro|trad:pro:)/.test(s.slot ?? ''))
			.length;

	it('adds a place and takes it away again, leaving who is on alone', async () => {
		const before = (await row()).slots.tradSound;
		expect(await proSeats()).toBe(1);
		const up = await run('needed', 'av', { ...pro, seen: '1', to: '2' });
		expect(up.status).toBeUndefined();
		expect(await proSeats()).toBe(2);
		const down = await run('needed', 'av', { ...pro, seen: '2', to: '1' });
		expect(down.status).toBeUndefined();
		expect(await proSeats()).toBe(1);
		expect((await row()).slots.tradSound).toBe(before);
	});

	it('is refused when the page is out of date, for a jump, and for a past day', async () => {
		expect((await run('needed', 'av', { ...pro, seen: '3', to: '4' })).status).toBe(409);
		expect((await run('needed', 'av', { ...pro, seen: '1', to: '3' })).status).toBe(400);
		expect(
			(await run('needed', 'av', { ...pro, seen: '1', to: '2' }, { today: '2026-12-20' })).status
		).toBe(409);
		expect(await proSeats()).toBe(1);
	});

	it('changes only the date of the page it was sent from, and only a job that date can have', async () => {
		// A past Sunday's place posted to a later date's page.
		const past = await run(
			'needed',
			'av',
			{ ...pro, seen: '1', to: '2' },
			{ date: '2026-12-27', today: '2026-12-20' }
		);
		expect(past.status).toBe(409);
		expect(
			(await run('needed', 'av', { ...pro, part: 'evening', seen: '0', to: '1' })).status
		).toBe(409);
		expect(await proSeats()).toBe(1);
	});

	it('never takes a place someone is on', async () => {
		const r = await run('needed', 'av', { ...pro, job: 'sound', seen: '1', to: '0' });
		expect(r.status).toBe(409);
		expect(String(r.data?.message)).toContain('Take them off it first');
		expect((await row()).slots.tradSound).toBe('Morgan');
	});

	it('is another team\u2019s to change only by that team\u2019s leader', async () => {
		for (const who of ['creative', 'worship', 'volunteer'])
			expect((await run('needed', who, { ...pro, seen: '1', to: '2' })).status, who).toBe(403);
		// One's own team named with another team's job.
		expect(
			(await run('needed', 'creative', { ...pro, team: 'creative', seen: '1', to: '2' })).status
		).toBe(403);
		expect(await proSeats()).toBe(1);
	});
});

describe('how many of a band place are needed', () => {
	const key = serviceKey(SUNDAY, 'cont');
	const drums = { team: 'band', id: SUNDAY, part: key, job: 'drums' };
	const seats = async (date = SUNDAY) =>
		(await listBandServices(env.DB, date, date))
			.find((s) => s.key === serviceKey(date, 'cont'))!
			.seats.filter((s) => s.positionId === 'drums').length;

	it('changes this date only, and goes back to the usual number', async () => {
		const n = await seats();
		const next = await seats('2026-12-13');
		const up = await run('needed', 'worship', { ...drums, seen: `${n}`, to: `${n + 1}` });
		expect(up.data?.message).toBeUndefined();
		expect(await seats()).toBe(n + 1);
		expect(await seats('2026-12-13')).toBe(next);
		await run('needed', 'worship', { ...drums, seen: `${n + 1}`, to: `${n}` });
		expect(await seats()).toBe(n);
	});

	it('keeps a held place, and is refused for another team\u2019s leader', async () => {
		const n = await seats();
		await setBandSlot(env.DB, {
			serviceKey: key,
			positionId: 'drums',
			seat: n,
			person: 'Sam',
			expected: '',
			by: 'Pat'
		});
		const r = await run('needed', 'worship', { ...drums, seen: `${n}`, to: `${n - 1}` });
		expect(r.status).toBe(409);
		expect(await seats()).toBe(n);
		for (const who of ['av', 'creative', 'volunteer'])
			expect(
				(await run('needed', who, { ...drums, seen: `${n}`, to: `${n + 1}` })).status,
				who
			).toBeGreaterThanOrEqual(403);
		expect(await seats()).toBe(n);
	});
});

describe('several people at once', () => {
	const puts = (...p: [string, string][]) =>
		JSON.stringify(p.map(([slot, person]) => ({ rowId: SUNDAY, slot, person })));

	it('puts each on, skips a place filled meanwhile and says so, and undoes exactly those', async () => {
		await run('needed', 'av', {
			team: 'av',
			id: SUNDAY,
			part: 'trad',
			job: 'pro',
			seen: '1',
			to: '2'
		});
		const before = await row();
		const picks = puts(['tradPro', 'Jamie'], ['trad:pro:2', 'Robin'], ['tradSound', 'Taylor']);
		const r = await run('putOn', 'av', { team: 'av', picks });
		expect(r.status).toBeUndefined();
		const done = (r.suggested as { done: { slot: string }[] }).done;
		expect(done.map((d) => d.slot)).toEqual(['tradPro', 'trad:pro:2']);
		expect((await row()).slots).toMatchObject({
			tradPro: 'Jamie',
			'trad:pro:2': 'Robin',
			tradSound: 'Morgan'
		});
		const u = await run('undoSuggest', 'av', { team: 'av', done: JSON.stringify(done) });
		expect(u.status).toBeUndefined();
		expect((await row()).slots).toEqual(before.slots);
	});

	it('is refused, and its Undo, once the day is over', async () => {
		const before = await row();
		const late = { date: '2026-12-27', today: '2026-12-20' };
		const picks = puts(['tradPro', 'Jamie']);
		expect((await run('putOn', 'av', { team: 'av', picks }, late)).status).toBe(409);
		expect(
			(await run('undoSuggest', 'av', { team: 'av', done: puts(['tradSound', 'Morgan']) }, late))
				.status
		).toBe(409);
		const band = JSON.stringify([
			{
				rowId: SUNDAY,
				person: 'Sam',
				band: { serviceKey: serviceKey(SUNDAY, 'cont'), positionId: 'drums', seat: 1 }
			}
		]);
		expect((await run('putOn', 'worship', { team: 'band', picks: band }, late)).status).toBe(409);
		expect((await row()).slots).toEqual(before.slots);
	});

	it('is refused whole for another team\u2019s place or leader', async () => {
		const before = await row();
		expect(
			(await run('putOn', 'creative', { team: 'av', picks: puts(['tradPro', 'Jamie']) })).status
		).toBe(403);
		expect(
			(
				await run('putOn', 'av', {
					team: 'av',
					picks: puts(['tradPro', 'Jamie'], ['photo', 'Casey'])
				})
			).status
		).toBe(403);
		expect((await row()).slots).toEqual(before.slots);
	});
});

describe('who said no', () => {
	it('is named to that team\u2019s leader only, and is not suggested again', async () => {
		const key = serviceKey(SUNDAY, 'cont');
		await setBandSlot(env.DB, {
			serviceKey: key,
			positionId: 'drums',
			seat: 1,
			person: 'Sam',
			expected: '',
			by: 'Pat'
		});
		await setBandDecline(env.DB, { rota: 'Sam', serviceKey: key, on: true });
		const seat = Object.values((await lead('worship')).seats).find(
			(s) => s.band?.serviceKey === key && s.band.positionId === 'drums'
		)!;
		expect(seat.saidNo).not.toBe('');
		expect(seat.candidates.map((c) => c.name)).not.toContain('Sam');
		for (const who of ['av', 'creative'])
			expect(
				Object.values((await lead(who)).seats).every((s) => !s.band && !s.saidNo),
				who
			).toBe(true);
	});
});

describe('who said no, once the seat is cleared', () => {
	it('is not suggested for that seat again, and is listed with the reason', async () => {
		const key = serviceKey(SUNDAY, 'cont');
		const at = { serviceKey: key, positionId: 'drums', seat: 1, by: 'Pat' };
		await setBandSlot(env.DB, { ...at, person: 'Sam', expected: '' });
		await setBandDecline(env.DB, { rota: 'Sam', serviceKey: key, on: true });
		// The leader takes Sam off the seat they said they can't make.
		await setBandSlot(env.DB, { ...at, person: '', expected: 'Sam' });
		const seat = Object.values((await lead('worship')).seats).find(
			(s) => s.band?.serviceKey === key && s.band.positionId === 'drums' && s.band.seat === 1
		)!;
		expect(seat.person).toBe('');
		expect(seat.candidates.map((c) => c.name)).not.toContain('Sam');
		expect(seat.pick).not.toBe('Sam');
		expect(seat.others.find((o) => o.name === 'Sam')?.why).toBe("Said they can't that day");
	});
});

describe('an empty Photo place whose job is held on the shoot', () => {
	it('says who, for the leader, and still offers the whole list', async () => {
		const made = await createShoot(
			env.DB,
			{
				title: 'Morning shoot',
				date: SUNDAY,
				start: '09:00',
				endTime: '',
				place: 'Hall',
				kind: 'photo',
				needs: '1',
				brief: 'Photo: The welcome',
				situations: '',
				uploadBy: '2026-12-09',
				albumUrl: ''
			},
			'Pat'
		);
		if (!made.ok) throw new Error('no shoot');
		const photo = async () =>
			Object.values((await lead('creative')).seats).find(
				(s) => s.slot === 'photo' && s.person === ''
			)!;
		expect((await photo()).onShoot).toBeUndefined();
		await claimShoot(env.DB, made.shoot.id, 'Casey Example', 'photo', TODAY);
		const seat = await photo();
		expect(seat.onShoot).toBe('Casey');
		// The leader may still put someone on the rota: the choice stays.
		expect(seat.candidates.length + seat.others.length).toBeGreaterThan(0);
	});
});

describe('the Shoots section', () => {
	const form = {
		title: 'Choir night',
		date: SUNDAY,
		start: '18:00',
		endTime: '',
		place: 'Hall',
		kind: 'photo',
		needs: '1',
		brief: 'Photo: The choir',
		situations: '',
		uploadBy: '2026-12-09',
		albumUrl: ''
	};
	const part = async (who: keyof typeof R, rota = 'Pat') =>
		shootsPart(env.DB, viewer(who, rota), await day());

	it('is missing for anyone who may not read the board', async () => {
		expect(await part('volunteer')).toBeNull();
		expect(await part('worship')).toBeNull();
		const child = { ...viewer('creative'), acting: true };
		expect(await shootsPart(env.DB, child, await day())).toBeNull();
	});

	it('carries the shot list and who got what by first name, to tick off in the panel', async () => {
		const added = await run('shootSave', 'creative', form);
		const { id } = added.shoot as { id: string };
		await claimShoot(env.DB, id, 'Pat Example', 'photo', SUNDAY);
		const key = allShots(parseShotList(form.brief))[0].key;
		expect((await part('member'))!.list[0]).toMatchObject({ brief: form.brief, ticks: {} });
		await setShotTick(env.DB, id, key, true, 'Pat Example');
		const theirs = (await part('member', 'Pat Example'))!;
		expect(theirs.list[0].ticks).toEqual({ [key]: { who: 'Pat', mine: true } });
		const others = (await part('member', 'Jordan Example'))!;
		expect(others.list[0].ticks).toEqual({ [key]: { who: 'Pat', mine: false } });
		expect(JSON.stringify(others)).not.toContain('Example');
	});

	it('lets a Creative leader add, change and take off a shoot, and nobody else', async () => {
		for (const who of ['volunteer', 'member', 'worship'])
			expect((await run('shootSave', who, form)).status, who).toBe(403);
		const added = await run('shootSave', 'creative', form);
		const { id, seen } = added.shoot as { id: string; seen: string };
		const mine = (await part('creative'))!;
		expect(mine.canAdd).toBe(true);
		expect(mine.list[0]).toMatchObject({ title: 'Choir night', shots: ['The choir'] });
		expect(mine.list[0].edit).toMatchObject({ seen });
		// A member reads the same shoot with nothing to change it by.
		const read = (await part('member'))!;
		expect(read).toMatchObject({ canAdd: false, templates: [] });
		expect(read.list[0].edit).toBeNull();

		const saved = await run('shootSave', 'creative', { ...form, place: 'Porch', id, seen });
		expect(saved.status).toBeUndefined();
		const stale = await run('shootSave', 'creative', { ...form, place: 'Attic', id, seen: 'old' });
		expect(stale.status).toBe(409);
		expect((await part('creative'))!.list[0].place).toBe('Porch');

		expect((await run('shootStatus', 'member', { id, to: 'archived' })).status).toBe(403);
		await run('shootStatus', 'creative', { id, to: 'archived' });
		expect((await part('creative'))!.list).toEqual([]);
		await run('shootStatus', 'creative', { id, to: 'open' });
		expect((await part('creative'))!.list).toHaveLength(1);
	});

	it('says what is wrong with a form, and keeps the board as it was', async () => {
		const r = await run('shootSave', 'creative', { ...form, title: '' });
		expect(r.status).toBe(400);
		expect((await part('creative'))!.list).toEqual([]);
	});

	it('gives a spot to the person signed in, once, and takes it back', async () => {
		const { id } = (await run('shootSave', 'creative', form)).shoot as { id: string };
		expect((await run('shootClaim', 'volunteer', { id })).status).toBe(403);
		const r = await run('shootClaim', 'member', { id, person: 'Morgan' }, { rota: 'Lee' });
		expect(r.status).toBeUndefined();
		const s = (await part('member', 'Lee'))!.list[0];
		expect(s.crew).toEqual([{ who: 'Lee', mine: true, job: 'photo', uploaded: false }]);
		expect((await run('shootClaim', 'member', { id }, { rota: 'Robin' })).status).toBe(409);
		await run('shootUnclaim', 'member', { id }, { rota: 'Lee' });
		expect((await part('member', 'Lee'))!.list[0].crew).toEqual([]);
	});

	// "Ask someone" (the board's own ask, shoot-asks.ts): the rules are the board's, the data is a leader's.
	describe('Ask someone', () => {
		const askData = async (who: keyof typeof R = 'creative') =>
			(await part(who))!.list[0].edit?.ask;
		beforeEach(() => {
			env.DB.raw
				.prepare(`UPDATE people SET creative_rota = 1 WHERE rota IN ('Sam', 'Casey')`)
				.run();
		});

		it('gives who can be asked to a leader only, and refuses everyone else', async () => {
			const { id } = (await run('shootSave', 'creative', form)).shoot as { id: string };
			expect((await part('member'))!.list[0].edit).toBeNull();
			expect((await askData())!.people).toEqual(expect.arrayContaining(['Sam', 'Casey']));
			for (const who of ['volunteer', 'member', 'worship']) {
				expect((await run('shootAsk', who, { id, person: 'Sam' })).status, who).toBe(403);
				expect((await run('shootAskWithdraw', who, { ask: 'x' })).status, who).toBe(403);
			}
			expect((await askData())!.asked).toEqual([]);
		});

		it('asks once, never twice, only the Creative rota, and takes the ask back', async () => {
			const { id } = (await run('shootSave', 'creative', form)).shoot as { id: string };
			expect((await run('shootAsk', 'creative', { id, person: 'Jordan' })).status).toBe(400);
			expect((await run('shootAsk', 'creative', { id, person: 'Sam' })).status).toBeUndefined();
			const after = (await askData())!;
			expect(after.people).not.toContain('Sam');
			expect(after.asked).toMatchObject([
				{ person: 'Sam', open: true, words: 'Asked Sam, waiting' }
			]);
			expect((await run('shootAsk', 'creative', { id, person: 'Sam' })).status).toBe(400);
			const ask = after.asked[0].id;
			expect((await run('shootAskWithdraw', 'creative', { ask })).status).toBeUndefined();
			expect((await run('shootAskWithdraw', 'creative', { ask })).status).toBe(400);
			expect((await askData())!.people).toContain('Sam');
		});

		it('offers no ask on a full shoot, and lets a leader put someone on it and take them off', async () => {
			const { id } = (await run('shootSave', 'creative', form)).shoot as { id: string };
			await run('shootClaim', 'member', { id }, { rota: 'Lee' });
			// Full: nobody can be asked, but a leader may still put someone on.
			expect(await askData()).toMatchObject({ full: true });
			expect((await run('shootAsk', 'creative', { id, person: 'Sam' })).status).toBe(400);
			for (const who of ['volunteer', 'member', 'worship']) {
				expect((await run('shootPutOn', who, { id, person: 'Sam' })).status, who).toBe(403);
				expect((await run('shootTakeOff', who, { id, person: 'Lee' })).status, who).toBe(403);
			}
			expect((await run('shootPutOn', 'creative', { id, person: 'Jordan' })).status).toBe(400);
			const put = await run('shootPutOn', 'creative', { id, person: 'Sam', job: 'photo' });
			expect(put.status).toBeUndefined();
			expect((await askData())!.on.map((c) => c.name)).toEqual(['Lee', 'Sam']);
			await run('shootTakeOff', 'creative', { id, person: 'Sam' });
			expect((await askData())!.on.map((c) => c.name)).toEqual(['Lee']);
		});
	});
});
