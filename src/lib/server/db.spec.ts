import { describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { isCreativeSlot, type Snapshot } from '#lib/rota-types.js';
import {
	addDays,
	currentCopy,
	diffSnapshot,
	getMeta,
	MIRROR_SHAPE,
	getService,
	listChecklists,
	openSlots,
	personByEmail,
	servicesInRange,
	setTick,
	stepKey,
	sundaysFor,
	ticksFor,
	todayIso,
	upsertSnapshot
} from './db';
import { seedChecklists } from './checklists.testutil';
import { memoryD1 } from './d1-sqlite.testutil';
import { handleHook, syncFromSheet } from './sync';
import { sign } from './sheet';

const snap = () => structuredClone(fixture) as Snapshot;
const count = (db: ReturnType<typeof memoryD1>, t: string) =>
	(db.raw.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;

describe('upsertSnapshot', () => {
	it('writes the whole fixture in one batch', async () => {
		const db = memoryD1();
		const counts = await upsertSnapshot(db, snap());
		expect(db.statementsRun).toBe(counts.statements);
		expect(count(db, 'people')).toBe(fixture.people.length);
		expect(count(db, 'services')).toBe(fixture.services.length);
		expect(count(db, 'draft')).toBe(fixture.draft.length);
		expect(count(db, 'training')).toBe(fixture.training.length);
		expect(count(db, 'checklists')).toBe(fixture.checklists.length);
		expect(count(db, 'away')).toBe(fixture.services.reduce((n, s) => n + s.away.length, 0));
		expect(count(db, 'logs')).toBe(4);
		const meta = await getMeta(db);
		expect(meta).toMatchObject({
			contract: 1,
			version: fixture.version,
			pulledAt: fixture.pulledAt
		});
		expect(meta?.setup?.coordinators).toBe('Nathan, Josh and Leslie');
		expect(meta?.choices?.contact).toContain('Email');
	});

	it('keeps Roster "Creative rota" (contract 1.10) and reads a missing one as false', async () => {
		const db = memoryD1();
		const s = snap();
		s.people[0].creativeRota = true;
		await upsertSnapshot(db, s);
		const copy = await currentCopy(db);
		expect(copy.people[0].creativeRota).toBe(true);
		expect(copy.people.slice(1).every((p) => !p.creativeRota)).toBe(true);
	});

	it('round-trips services exactly, including the second Christmas Eve row', async () => {
		const db = memoryD1();
		await upsertSnapshot(db, snap());
		const copy = await currentCopy(db);
		const byId = new Map(copy.services.map((s) => [s.id, s]));
		for (const s of fixture.services) expect(byId.get(s.id)).toEqual(s);
		expect(await getService(db, '2026-12-24#2')).toMatchObject({ special: true });
		expect(copy.people).toEqual(fixture.people);
	});

	it('replaces: a person or service dropped from the Sheet is gone, ticks stay', async () => {
		const db = memoryD1();
		await upsertSnapshot(db, snap());
		await setTick(db, 'Pat', '2026-11-29', stepKey('Traditional', 'Sound', 0), true);
		const next = snap();
		next.version = 'v2';
		next.people = next.people.filter((p) => p.rota !== 'Drew');
		next.services = next.services.filter((s) => s.id !== '2027-01-17');
		await upsertSnapshot(db, next);
		expect(count(db, 'people')).toBe(fixture.people.length - 1);
		expect(await getService(db, '2027-01-17')).toBeNull();
		expect(await ticksFor(db, 'Pat', '2026-11-29')).toEqual(['Traditional|Sound|0']);
		expect((await getMeta(db))?.version).toBe('v2');
	});

	it('leaves the last good copy when the batch fails', async () => {
		const db = memoryD1();
		await upsertSnapshot(db, snap());
		const bad = snap();
		bad.version = 'v-bad';
		bad.people.push({ ...bad.people[0] }); // duplicate rota key -> constraint error
		await expect(upsertSnapshot(db, bad)).rejects.toThrow();
		expect(count(db, 'people')).toBe(fixture.people.length);
		expect((await getMeta(db))?.version).toBe(fixture.version);
	});
});

describe('diffSnapshot', () => {
	it('is empty against itself', () => {
		const s = snap();
		expect(diffSnapshot({ services: s.services, people: s.people }, s).empty).toBe(true);
	});

	it('names added, removed and changed services, people and slots', () => {
		const prev = snap();
		const next = snap();
		next.services[0].slots.tradSound = 'Casey';
		next.services[1].away = [...next.services[1].away, 'Lee'];
		next.services = next.services.filter((s) => s.id !== '2027-01-17');
		next.services.push({ ...next.services[0], id: '2027-01-24', date: '2027-01-24' });
		next.people[2].maxPerMonth = '5';
		const d = diffSnapshot(prev, next);
		expect(d.services).toEqual({
			added: ['2027-01-24'],
			removed: ['2027-01-17'],
			changed: [prev.services[0].id, prev.services[1].id]
		});
		expect(d.slots).toEqual([
			{
				id: prev.services[0].id,
				slot: 'tradSound',
				was: prev.services[0].slots.tradSound,
				now: 'Casey'
			}
		]);
		expect(d.people.changed).toEqual([prev.people[2].rota]);
		expect(d.empty).toBe(false);
	});
});

describe('read helpers', () => {
	it('servicesInRange, sundaysFor and openSlots', async () => {
		const db = memoryD1();
		await upsertSnapshot(db, snap());

		const dec = await servicesInRange(db, '2026-12-01', '2026-12-31');
		expect(dec.map((s) => s.id)).toEqual([
			'2026-12-06',
			'2026-12-13',
			'2026-12-20',
			'2026-12-24',
			'2026-12-24#2',
			'2026-12-27'
		]);

		const mine = await sundaysFor(db, 'Morgan', '2026-11-22');
		expect(mine.length).toBeGreaterThan(0);
		for (const m of mine) {
			expect(m.jobs.length > 0 || m.standby || m.learning || m.away).toBe(true);
		}
		const eve = mine.find((m) => m.service.id === '2026-12-24');
		expect(eve?.jobs).toEqual(['tradStream']);

		const open = await openSlots(db, '2026-11-22', 8);
		const expected = fixture.services
			.filter((s) => s.date <= addDays('2026-11-22', 55))
			.flatMap((s) =>
				Object.entries(s.slots)
					// An empty Photo or Video is nobody doing it, never an open job.
					.filter(([k, v]) => v === '' && !isCreativeSlot(k))
					.map(([k]) => `${s.id}:${k}`)
			);
		expect(open.map((o) => `${o.id}:${o.slot}`)).toEqual(expected);
		expect(open.some((o) => o.slot === 'contSound' && o.id === '2026-12-24')).toBe(false); // '—'

		expect((await personByEmail(db, ' PAT@example.com '))?.rota).toBe('Pat');
		await seedChecklists(db);
		expect((await listChecklists(db))[0].steps.length).toBeGreaterThan(1);
	});

	it('dates', () => {
		expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
		expect(todayIso(new Date('2026-11-22T03:00:00Z'))).toBe('2026-11-21');
	});
});

describe('hook and sync', () => {
	const SECRET = 'c'.repeat(64);

	function env() {
		const notify = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'));
		return {
			DB: memoryD1(),
			SHEET_SECRET: SECRET,
			NOTIFY_SECRET: 'n'.repeat(64),
			REALTIME: { fetch: notify } as unknown as Fetcher,
			notify
		};
	}

	async function hookRequest(payload: object, secret = SECRET, now = Date.now()) {
		const body = JSON.stringify(await sign(secret, JSON.stringify(payload), now));
		return new Request('https://hub/api/hook', { method: 'POST', body });
	}

	it('refuses a bad signature with 401 and does not sync', async () => {
		const e = env();
		const deferred: Promise<unknown>[] = [];
		const req = await hookRequest({ event: 'changed', reason: 'onEdit', version: 'v' }, 'wrong');
		const res = await handleHook(e, req, (p) => deferred.push(p));
		expect(res.status).toBe(401);
		expect(await res.text()).toBe('Refused'); // the reason stays in the log only
		await Promise.all(deferred);
		expect(count(e.DB, 'services')).toBe(0);
		expect(e.notify).not.toHaveBeenCalled();
		expect(count(e.DB, 'audit')).toBe(0);
	});

	it('refuses an expired hook and a junk body', async () => {
		const e = env();
		const old = await hookRequest(
			{ event: 'changed', reason: 'onEdit', version: 'v' },
			SECRET,
			Date.now() - 400_000
		);
		expect((await handleHook(e, old, () => {})).status).toBe(401);
		const junk = new Request('https://hub/api/hook', { method: 'POST', body: 'hello' });
		expect((await handleHook(e, junk, () => {})).status).toBe(401);
	});

	it('answers 204 and asks the room to pull (manual = force)', async () => {
		const e = env();
		for (const [reason, force] of [
			['onEdit', false],
			['manual', true]
		] as const) {
			const deferred: Promise<unknown>[] = [];
			const res = await handleHook(
				e,
				await hookRequest({ event: 'changed', reason, version: 'v' }),
				(p) => deferred.push(p)
			);
			expect(res.status).toBe(204);
			await Promise.all(deferred);
			const [url, init] = e.notify.mock.calls.at(-1)!;
			expect(url).toBe('https://realtime/pull');
			expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${'n'.repeat(64)}`);
			expect(JSON.parse(String(init?.body))).toEqual({ force, who: `hook:${reason}` });
		}
		expect(count(e.DB, 'services')).toBe(0); // the room's alarm does the pull, not the hook
	});

	it('syncs in the hook itself when the room cannot be reached', async () => {
		const e = { ...env(), REALTIME: undefined };
		const deferred: Promise<unknown>[] = [];
		const res = await handleHook(
			e,
			await hookRequest({ event: 'changed', reason: 'onEdit', version: 'v' }),
			(p) => deferred.push(p)
		);
		expect(res.status).toBe(204);
		await Promise.all(deferred);
		expect(count(e.DB, 'services')).toBe(fixture.services.length);
	});

	it('notifies the room with the new version after a sync', async () => {
		const e = env();
		expect(await syncFromSheet(e)).toMatchObject({ changed: true, notified: true });
		const [url, init] = e.notify.mock.calls[0];
		expect(url).toBe('https://realtime/notify');
		expect(JSON.parse(String(init?.body))).toEqual({ version: fixture.version });
	});

	it('skips an unchanged version, unless forced', async () => {
		const e = env();
		expect((await syncFromSheet(e)).changed).toBe(true);
		expect(await syncFromSheet(e)).toMatchObject({ changed: false, notified: false });
		expect(e.notify).toHaveBeenCalledTimes(1);
		expect(await syncFromSheet(e, { force: true })).toMatchObject({
			changed: true,
			notified: true
		});
		expect(e.notify).toHaveBeenCalledTimes(2);
	});

	it('rewrites an unchanged version once when the mirror shape has moved on', async () => {
		const e = env();
		expect((await syncFromSheet(e)).changed).toBe(true);
		await e.DB.prepare(`UPDATE meta SET value = '1' WHERE key = 'mirrorShape'`).run();
		expect((await syncFromSheet(e)).changed).toBe(true);
		expect((await getMeta(e.DB))?.mirrorShape).toBe(MIRROR_SHAPE);
		expect((await syncFromSheet(e)).changed).toBe(false);
	});

	it('keeps the last good copy when the Sheet speaks an unknown contract', async () => {
		const e = { ...env(), SHEET_URL: 'https://s.example/exec' };
		await upsertSnapshot(e.DB, snap());
		const fetcher = async () => Response.json({ ...fixture, contract: 2, version: 'v-next' });
		await expect(syncFromSheet(e, { fetcher })).rejects.toThrow(/contract 2/);
		expect((await getMeta(e.DB))?.version).toBe(fixture.version);
		expect(e.notify).not.toHaveBeenCalled();
	});
});
