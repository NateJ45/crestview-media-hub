// The Creative rota in the hub (docs/CREATIVE-SPLIT-PLAN.md step 5, docs/REFERENCE.md "Creative
// rota in the hub"): the seed, the guarded writes and the overlay. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getService, listPeople, listTraining } from './db';
import { refreshMirror } from './sync';
import { callAction } from './sheet';
import { accessByEmail } from './sign-in-access';
import { buildFeed } from './calendar-feed';
import { seedRota } from './rota-seed.testutil';
import { addCreativeContact, seedCreative, readCreative } from './creative-rota';

const snap = () => structuredClone(fixture) as Snapshot;

const rows = (db: ReturnType<typeof memoryD1>, sql: string) => db.raw.prepare(sql).all();

/** A hub seeded from the placeholder rota, the way live holds it. */
async function ready() {
	const db = memoryD1();
	await seedRota(db, snap());
	return { DB: db };
}

describe('the seed', () => {
	it('fills the tables and the mirror carries the Creative columns', async () => {
		const e = await ready();
		const state = await readCreative(e.DB);
		expect(state.slots.get('2026-11-22|photo')).toBe('Casey');
		expect(state.slots.get('2026-11-22|video')).toBe('Taylor');
		expect(state.marks.get('Morgan Example|photo')).toBe('Trained');
		const first = await getService(e.DB, '2026-11-22');
		expect(first?.slots.photo).toBe('Casey');
	});

	it('is idempotent, archives (never deletes) and follows a changed snapshot', async () => {
		const db = memoryD1();
		const a = snap();
		a.people[0].creativeRota = true;
		a.people[11].creativeRota = true; // Drew: Paused, so Creative only: a contact record
		await seedCreative(db, a);
		expect(await seedCreative(db, a)).toEqual({ members: 0, contacts: 0, slots: 0, marks: 0 });
		expect(rows(db, `SELECT rota, full, email FROM creative_contacts`)).toEqual([
			{ rota: 'Drew', full: 'Drew Example', email: 'drew@example.com' }
		]);
		const b = snap();
		b.people[11].creativeRota = true;
		b.services[0].slots.photo = 'Morgan';
		const counts = await seedCreative(db, b);
		expect(counts).toMatchObject({ members: 1, slots: 1 });
		const members = rows(db, `SELECT rota, archived_at FROM creative_members ORDER BY rota`) as {
			rota: string;
			archived_at: string | null;
		}[];
		expect(members.find((m) => m.rota === 'Sam')?.archived_at).toBeTruthy();
		expect((await readCreative(db)).slots.get('2026-11-22|photo')).toBe('Morgan');
	});
});

describe('the hub is the only writer', () => {
	it('setSlot for Photo or Video is answered by the hub with the guarded shape', async () => {
		const e = await ready();
		const put = (value: string, expected?: string) =>
			callAction(e, {
				action: 'setSlot',
				by: 'Pat',
				id: '2026-11-29',
				slot: 'video',
				value,
				expected
			});
		expect(await put('Taylor', '')).toEqual({ ok: true, version: 'hub' });
		expect(await put('Casey', '')).toMatchObject({ ok: false, reason: 'stale', current: 'Taylor' });
		expect(await put('Nobody Here', 'Taylor')).toMatchObject({ ok: false, reason: 'invalid' });
		const audit = rows(e.DB, `SELECT detail FROM audit WHERE action = 'creative:slot'`) as {
			detail: string;
		}[];
		expect(audit.map((r) => JSON.parse(r.detail))).toEqual([{ id: '2026-11-29', slot: 'video' }]);
	});

	it('the pull lays the hub tables over the mirror', async () => {
		const e = await ready();
		await callAction(e, {
			action: 'setSlot',
			by: 'Pat',
			id: '2026-11-22',
			slot: 'photo',
			value: 'Morgan',
			expected: 'Casey'
		});
		await refreshMirror(e);
		expect((await getService(e.DB, '2026-11-22'))?.slots.photo).toBe('Morgan');
		expect((await readCreative(e.DB)).slots.get('2026-11-22|photo')).toBe('Morgan');
		// A hub edit alone still rewrites the mirror at the next pull.
		await callAction(e, {
			action: 'setSlot',
			by: 'Pat',
			id: '2026-11-22',
			slot: 'photo',
			value: 'Taylor',
			expected: 'Morgan'
		});
		expect((await refreshMirror(e)).changed).toBe(true);
		expect((await getService(e.DB, '2026-11-22'))?.slots.photo).toBe('Taylor');
	});

	it('marks go up only, from the hub', async () => {
		const e = await ready();
		const mark = (value: string, expected?: string) =>
			callAction(e, {
				action: 'setTraining',
				by: 'Pat',
				name: 'Casey Example',
				job: 'video',
				value,
				expected
			});
		expect(await mark('Trained', 'Training')).toEqual({ ok: true, version: 'hub' });
		expect(await mark('Training', 'Trained')).toMatchObject({ ok: false, reason: 'invalid' });
		expect(await mark('Trained', 'Not trained')).toMatchObject({ ok: false, reason: 'stale' });
		await refreshMirror(e);
		const casey = (await listTraining(e.DB)).find((t) => t.name === 'Casey Example');
		expect(casey?.video).toBe('Trained');
	});

	it('Creative rota membership is the hub, with expected', async () => {
		const e = await ready();
		const r = await callAction(e, {
			action: 'setRosterField',
			by: 'Pat',
			name: 'Jamie',
			field: 'creativeRota',
			value: 'Yes',
			expected: ''
		});
		expect(r.ok).toBe(true);
		await refreshMirror(e);
		expect((await listPeople(e.DB)).find((p) => p.rota === 'Jamie')?.creativeRota).toBe(true);
	});

	it('a Creative-only contact record appears in the rota copy and may sign in', async () => {
		const e = await ready();
		const r = await addCreativeContact(e.DB, 'Pat', {
			full: 'Quinn Example',
			email: 'Quinn@Example.com'
		});
		expect(r).toEqual({ ok: true, rota: 'Quinn' });
		expect(
			await addCreativeContact(e.DB, 'Pat', { full: 'Quinn Other', email: 'quinn2@example.com' })
		).toMatchObject({ ok: false, field: 'rota' });
		expect(
			await addCreativeContact(e.DB, 'Pat', {
				full: 'Pat Two',
				email: 'pat@example.com',
				rota: 'Patty'
			})
		).toMatchObject({ ok: false, field: 'email' });
		await refreshMirror(e);
		const quinn = (await listPeople(e.DB)).find((p) => p.rota === 'Quinn');
		expect(quinn).toMatchObject({ creativeRota: true, status: 'Not on rota' });
		expect((await listTraining(e.DB)).some((t) => t.name === 'Quinn Example')).toBe(true);
		const access = await accessByEmail(e.DB, 'quinn@example.com', '');
		expect(access).not.toBeNull();
		// They can be put on Photo now.
		expect(
			await callAction(e, {
				action: 'setSlot',
				by: 'Pat',
				id: '2026-12-06',
				slot: 'photo',
				value: 'Quinn',
				expected: ''
			})
		).toMatchObject({ ok: true });
		// No audit row carries the name or the address.
		const details = rows(e.DB, `SELECT detail FROM audit WHERE action LIKE 'creative:%'`) as {
			detail: string;
		}[];
		for (const d of details) expect(d.detail).not.toMatch(/Quinn|example\.com/i);
	});

	it('"I can\'t make it" frees Photo here', async () => {
		const e = await ready();
		const r = await callAction(e, {
			action: 'cantMakeIt',
			by: 'Casey',
			id: '2026-11-29',
			expected: 'photo'
		});
		expect(r.ok).toBe(true);
		expect((await readCreative(e.DB)).slots.get('2026-11-29|photo')).toBe('');
	});

	it('the calendar feed carries a Creative Sunday the hub holds', async () => {
		const e = await ready();
		await callAction(e, {
			action: 'setSlot',
			by: 'Pat',
			id: '2026-12-13',
			slot: 'video',
			value: 'Taylor',
			expected: ''
		});
		await refreshMirror(e);
		const ics = (await buildFeed(e.DB, 'Taylor', '2026-12-06', new Date('2026-12-06T12:00:00Z')))!;
		expect(ics).toContain('Video');
		expect(ics).toContain('20261213');
	});
});
