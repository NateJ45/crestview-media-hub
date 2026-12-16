// Filling a place of a team added in the hub from the service page (docs/TEAMS-AS-DATA-AUDIT.md
// "On the service page"): its leader gets the Fill panel for those places and nothing of AV's,
// Creative's or the band's, the write is "Who's on"'s own, and nobody else's leader gets or may do
// it. Over the real migrations. Made-up team `xyz`, placeholder people.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { render } from 'svelte/server';
import fixture from '../../../../fixtures/snapshot.json';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { setCatalog } from '#lib/catalog.js';
import type { Action, Snapshot, SlotKey } from '#lib/rota-types.js';
import { personIn } from '#lib/slots.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import { memoryD1 } from '../d1-sqlite.testutil';
import { seedRota } from '../rota-seed.testutil';

const env: Record<string, unknown> = { DB: null, PUBLIC_ORIGIN: 'https://hub.example' };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { hubCatalogAction, loadCatalog } = await import('../catalog');
const { addDays, listPeople, servicesInRange, withTeamSeats } = await import('../db');
const { callAction } = await import('../sheet');
const { refreshMirror } = await import('../sync');
const { addTeamMember } = await import('../team-members');
const { loadTeamFeatures, loadTeamNames } = await import('../teams-db');
const { createTeam, retireTeam } = await import('../teams-manage');
const { loadServicePage } = await import('./index');
const { leadActionsWith } = await import('./lead-actions');
const LeadFill = (await import('#lib/components/service/LeadFill.svelte')).default;

const NOW = new Date('2026-12-15T15:00:00Z');
const TODAY = '2026-12-15';
// Written out: `rolesOf` keeps only roles of teams loaded at the time, and these are made later.
const team = (...t: string[]) => ['volunteer', ...t] as AnyRole[];
const ROLES: Record<string, AnyRole[]> = {
	xyz: team('xyz:lead'),
	offRota: ['guest', 'xyz:lead'] as AnyRole[],
	member: team('xyz:member'),
	other: team('abc:lead'),
	creative: team('creative:lead'),
	worship: team('worship:lead'),
	av: rolesOf('coordinator'),
	admin: rolesOf('admin')
};
let db: ReturnType<typeof memoryD1>;
let sam: string;
let pat: string;
let id: string;
let date: string;
let slot: SlotKey;
let key: string;

const mirror = () => refreshMirror({ DB: db }, { force: true, who: 'test' });
const actions = leadActionsWith(() => ({ env: { DB: db } as never, db, refresh: mirror }));
const holder = async () =>
	personIn(
		(await withTeamSeats(db, await servicesInRange(db, date, date))).find((r) => r.id === id)!,
		slot
	);
async function lead(who: string) {
	const viewer = { roles: ROLES[who], rota: 'Pat', person: 'Pat', acting: false };
	return (await loadServicePage(db, viewer, date, TODAY)).lead;
}
async function post(who: string, body: Record<string, string>, name = 'slot') {
	const url = new URL(`https://hub.example/my/schedule/${date}`);
	const locals = { roles: ROLES[who], role: 'volunteer', rota: 'Pat', user: { id: 'u1' } };
	try {
		const r = (await actions[name]({
			locals,
			url,
			request: new Request(url, { method: 'POST', body: new URLSearchParams(body) })
		} as never)) as { status?: number } | undefined;
		return r?.status ?? 200;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
	db = memoryD1();
	env.DB = db;
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await createTeam(db, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await createTeam(db, 'Pat', ['admin'], { key: 'abc', name: 'Kitchen' });
	await loadTeamNames(db);
	await loadTeamFeatures(db);
	const job = { team: 'xyz', name: 'Door', hue: 'cam', icon: 'mic', arriveMinutes: 15 };
	await hubCatalogAction(db, { action: 'addJob', by: 'Pat', ...job } as Action);
	const door = (await loadCatalog(db)).jobs.find((j) => j.name === 'Door')!.key;
	const people = (await listPeople(db)).filter((p) => p.full && p.status === 'On rota');
	[sam, pat] = people.map((p) => p.rota);
	for (const [n, p] of people.slice(0, 2).entries()) {
		await addTeamMember(db, { subject: p.rota, kind: 'rota', team: 'xyz', level: 'member' }, 'Pat');
		db.raw
			.prepare(
				`INSERT INTO job_marks (job, name, value, changed_at, changed_by) VALUES (?, ?, ?, ?, 'Pat')`
			)
			.run(door, p.full, n ? 'Training' : 'Trained', NOW.toISOString());
	}
	await mirror();
	const sunday = (await servicesInRange(db, TODAY, addDays(TODAY, 55))).find((r) => !r.special)!;
	[id, date, slot] = [sunday.id, sunday.date.slice(0, 10), `trad:${door}:1` as SlotKey];
	key = `${id}|${slot}`;
	// Nobody has another job that day, so both are free.
	db.raw
		.prepare(`UPDATE assignments SET person = '' WHERE service_id = ? AND person IN (?, ?)`)
		.run(id, sam, pat);
	for (const person of [sam, pat])
		await callAction({ DB: db } as never, {
			action: 'setAway',
			by: 'Pat',
			id,
			person,
			away: false
		});
	await callAction({ DB: db } as never, {
		action: 'addSeat',
		by: 'Pat',
		id,
		part: 'trad',
		job: door
	});
	await mirror();
});
afterEach(() => {
	vi.useRealTimers();
	setCatalog(null);
	setTeamNames(null);
	setTeamFeatures(null);
});

describe('the team’s leader', () => {
	it.each(['xyz', 'offRota'])('%s gets its own places and no other team’s', async (who) => {
		const got = (await lead(who))!;
		expect(Object.keys(got.seats)).toEqual([key]);
		expect(got).toMatchObject({ teams: [], cards: {} });
		expect(got.seats[key]).toMatchObject({ team: 'xyz', own: true, person: '', ask: null });
		expect(got.seats[key].candidates.map((c) => [c.name, c.why[0]])).toEqual([
			[sam, 'Trained'],
			[pat, 'Still learning']
		]);
	});

	it('fills, changes and empties it, with the same stale check', async () => {
		const set = (value: string, expected: string) => post('xyz', { id, slot, value, expected });
		expect(await set(sam, '')).toBe(200);
		expect(await holder()).toBe(sam);
		expect((await lead('xyz'))!.seats[key]).toMatchObject({ person: sam });
		expect(await set(pat, '')).toBe(409);
		expect(await set(pat, sam)).toBe(200);
		expect(await set('', pat)).toBe(200);
		expect(await holder()).toBe('');
	});

	it('sees that someone is busy that day and never why', async () => {
		await callAction({ DB: db } as never, {
			action: 'setAway',
			by: 'Pat',
			id,
			person: sam,
			away: true
		});
		await mirror();
		const seat = (await lead('xyz'))!.seats[key];
		expect(seat.candidates.map((c) => c.name)).toEqual([pat]);
		expect(seat.others).toEqual([{ name: sam, label: sam, why: 'Busy that day' }]);
	});

	it('is offered no Ask, which a hub team’s place does not have', async () => {
		const seat = (await lead('xyz'))!.seats[key];
		const { body } = render(LeadFill, { props: { open: true, seat, title: 'Door', who: '' } });
		const ask = />\s*Ask\s*</;
		expect(body).not.toMatch(ask);
		for (const name of ['ask', 'fillNow', 'askInTurn'])
			expect(await post('xyz', { id, slot, person: sam, people: sam }, name), name).toBe(403);
		expect(await holder()).toBe('');
	});

	it('fills no AV or Creative place from here', async () => {
		const was = db.raw.prepare(`SELECT * FROM assignments ORDER BY service_id, slot`).all();
		for (const s of ['tradSound', 'photo', 'trad:camera:2', 'standby', 'nonsense'])
			expect(await post('xyz', { id, slot: s, value: '', expected: '' }), s).toBeGreaterThan(402);
		expect(db.raw.prepare(`SELECT * FROM assignments ORDER BY service_id, slot`).all()).toEqual(
			was
		);
	});
});

describe('everyone else', () => {
	it('gets no Fill for it and is refused the write', async () => {
		for (const who of ['member', 'other', 'creative', 'worship', 'av']) {
			expect(Object.keys((await lead(who))?.seats ?? {}), who).not.toContain(key);
			expect(await post(who, { id, slot, value: sam, expected: '' }), who).toBe(403);
		}
		expect(await holder()).toBe('');
		expect(Object.keys((await lead('admin'))!.seats)).toContain(key);
		expect(await post('admin', { id, slot, value: sam, expected: '' })).toBe(200);
	});

	it('adds nothing to the AV leader’s own part', async () => {
		const withPlace = await lead('av');
		db.raw.prepare(`DELETE FROM assignments WHERE slot = ?`).run(slot);
		await mirror();
		expect(await lead('av')).toEqual(withPlace);
	});

	it('is nobody’s once the team is retired', async () => {
		await retireTeam(db, 'Pat', ['admin'], 'xyz');
		await loadTeamNames(db);
		await loadTeamFeatures(db);
		expect(await lead('xyz')).toBeNull();
		expect(await post('xyz', { id, slot, value: sam, expected: '' })).toBe(403);
	});
});
