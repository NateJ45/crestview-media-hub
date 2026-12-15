// Any number of jobs and seats (flexible services step 5, docs/REFERENCE.md "Seats").
import { describe, expect, it } from 'vitest';
import { setCatalog } from '#lib/catalog.js';
import { NOT_NEEDED } from '#lib/rota-types.js';
import { hubAvAction, overlayAv, readAv } from './av-rota.js';
import { readCatalog } from './catalog.js';
import { memoryD1 } from './d1-sqlite.testutil.js';
import { getService, listTraining, openSlots, upsertSnapshot } from './db.js';
import { fixtureSnapshot, callAction } from './sheet.js';
import { seedRota } from './rota-seed.testutil.js';

const NOW = new Date('2026-11-01T12:00:00Z');
const BY = 'Sam';

async function setup() {
	const db = memoryD1();
	const { raw } = db;
	await seedRota(db, fixtureSnapshot(), NOW);
	setCatalog(await readCatalog(db));
	const id = (
		raw
			.prepare(
				`SELECT s.service_id FROM av_sundays s JOIN assignments a ON a.service_id = s.service_id
				 WHERE a.slot = 'tradCamera' AND s.special = 0 AND a.person != '—' ORDER BY s.date LIMIT 1`
			)
			.get() as {
			service_id: string;
		}
	).service_id;
	/** The pull's overlay, then the mirror written, as a sync does it. */
	const mirror = async () => {
		const snap = overlayAv(fixtureSnapshot(), await readAv(db), '2026-11-01');
		await upsertSnapshot(db, snap);
		return (await getService(db, id))!;
	};
	const seat = (part: 'trad' | 'cont' | 'day', job: string) =>
		hubAvAction(db, { action: 'addSeat', by: BY, id, part, job }, NOW);
	const put = (slot: string, value: string, expected?: string) =>
		hubAvAction(
			db,
			{ action: 'setSlot', by: BY, id, slot: slot as 'tradSound', value, expected },
			NOW
		);
	return { db, raw, id, mirror, seat, put };
}

const trainedOn = (raw: ReturnType<typeof memoryD1>['raw'], job: string) =>
	(
		raw
			.prepare(
				`SELECT p.rota FROM av_people p JOIN av_training t ON t.name = p."full"
				 WHERE t.job = ? AND t.value = 'Trained' AND p.status = 'On rota' AND p.until = ''
				 ORDER BY p.rota LIMIT 1`
			)
			.get(job) as { rota: string }
	).rota;

describe('a seat added to one date', () => {
	it('is added empty, filled, mirrored and counted', async () => {
		const { db, raw, id, mirror, seat, put } = await setup();
		expect(await seat('trad', 'camera')).toMatchObject({ ok: true });
		expect((await mirror()).slots['trad:camera:2']).toBe('');
		expect(
			(await openSlots(db, '2026-11-01', 52)).some((s) => s.id === id && s.slot === 'trad:camera:2')
		).toBe(true);
		const who = trainedOn(raw, 'camera');
		expect(await put('trad:camera:2', who, '')).toMatchObject({ ok: true });
		expect((await mirror()).slots['trad:camera:2']).toBe(who);
		// The six old seats are untouched by it (Photo and Video are rows of their own since 0241).
		expect(
			raw
				.prepare(
					`SELECT count(*) AS n FROM assignments
					 WHERE service_id = ? AND slot NOT IN ('photo', 'video')`
				)
				.get(id)
		).toEqual({ n: 7 });
	});

	it('refuses a seat the date does not have, and a name not trained', async () => {
		const { put, seat } = await setup();
		expect(await put('trad:camera:2', '')).toMatchObject({ ok: false, reason: 'not_found' });
		await seat('trad', 'camera');
		expect(await put('trad:camera:2', 'Nobody Known')).toMatchObject({
			ok: false,
			reason: 'invalid'
		});
	});

	it('goes when marked not needed, and comes back with the same key', async () => {
		const { mirror, seat, put } = await setup();
		await seat('cont', 'camera');
		await put('cont:camera:1', NOT_NEEDED);
		expect((await mirror()).slots['cont:camera:1']).toBeUndefined();
		await seat('cont', 'camera');
		expect((await mirror()).slots['cont:camera:1']).toBe('');
	});

	it('is freed by "I can\'t make it"', async () => {
		const { db, raw, id, mirror, seat, put } = await setup();
		await seat('trad', 'camera');
		const who = trainedOn(raw, 'camera');
		await put('tradCamera', '');
		await put('trad:camera:2', who);
		const res = await callAction({ DB: db }, { action: 'cantMakeIt', by: who, id });
		expect(res.ok).toBe(true);
		expect((await mirror()).slots['trad:camera:2']).toBe('');
	});
});

describe('a second Photo', () => {
	it("follows Photo's rule, so a Creative person who is not on the AV rota may take it", async () => {
		const { raw, mirror, seat, put } = await setup();
		raw
			.prepare(
				`INSERT INTO av_people (rota, "full", status, changed_at, changed_by)
				 VALUES ('Zed', 'Zed Placeholder', 'Not on rota', ?, 'Sam')`
			)
			.run(NOW.toISOString());
		await mirror();
		// The Creative rota's own flag, which the pull lays over the mirror.
		raw.prepare(`UPDATE people SET creative_rota = 1 WHERE rota = 'Zed'`).run();
		expect(await seat('day', 'photo')).toMatchObject({ ok: true });
		expect(await put('day:photo:2', 'Nobody Known')).toMatchObject({ ok: false });
		expect(await put('day:photo:2', 'Zed')).toMatchObject({ ok: true });
	});
});

describe('a job added in the hub', () => {
	it('takes marks, then only marked people', async () => {
		const { db, raw, mirror, seat, put } = await setup();
		expect(
			await callAction({ DB: db }, { action: 'addJob', by: BY, team: 'av', name: 'Projector' })
		).toMatchObject({ ok: true });
		setCatalog(await readCatalog(db));
		const job = (
			raw.prepare(`SELECT key FROM jobs WHERE name = 'Projector'`).get() as { key: string }
		).key;
		expect(await seat('trad', job)).toMatchObject({ ok: true });
		const person = raw
			.prepare(
				`SELECT rota, "full" AS full FROM av_people WHERE status = 'On rota' AND until = '' LIMIT 1`
			)
			.get() as { rota: string; full: string };
		const slot = `trad:${job}:1`;
		expect(await put(slot, person.rota)).toMatchObject({ ok: false, reason: 'invalid' });
		expect(
			await hubAvAction(
				db,
				{ action: 'setTraining', by: BY, name: person.full, job: job as 'sound', value: 'Trained' },
				NOW
			)
		).toMatchObject({ ok: true });
		expect(await put(slot, person.rota)).toMatchObject({ ok: true });
		expect((await mirror()).slots[slot as 'tradSound']).toBe(person.rota);
		expect((await listTraining(db)).find((t) => t.name === person.full)?.[job]).toBe('Trained');
	});
});

describe('new dates from a service type', () => {
	it('get every seat the type asks for', async () => {
		const { db, raw } = await setup();
		raw.prepare(`UPDATE type_jobs SET need = 2 WHERE type = 'cont' AND job = 'sound'`).run();
		const res = await hubAvAction(
			db,
			{
				action: 'addSpecialService',
				by: BY,
				date: '2026-12-24',
				name: 'Carols',
				times: '7 pm',
				type: 'cont'
			},
			NOW
		);
		expect(res).toMatchObject({ ok: true });
		const rows = raw
			.prepare(
				`SELECT slot, person FROM assignments WHERE service_id LIKE '2026-12-24%' ORDER BY slot`
			)
			.all() as { slot: string; person: string }[];
		expect(rows.map((r) => r.slot)).toContain('cont:sound:2');
		expect(rows.find((r) => r.slot === 'cont:sound:2')?.person).toBe('');
	});
});
