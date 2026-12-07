// The Creative rota in the hub (docs/CREATIVE-SPLIT-PLAN.md step 5, docs/REFERENCE.md "Creative
// rota in the hub"): both switch states. Placeholder names only; never a real Sheet (a fake fetch
// stands in for the script).
import { describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getService, listPeople, listTraining, getMeta } from './db';
import { syncFromSheet } from './sync';
import { callAction } from './sheet';
import { accessByEmail } from './sign-in-access';
import { buildFeed } from './calendar-feed';
import {
	addCreativeContact,
	compareCreative,
	importCreative,
	readCreative,
	readOverlap
} from './creative-rota';

const snap = () => structuredClone(fixture) as Snapshot;
const json = (body: unknown) =>
	new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

/** A fake script: GET answers the snapshot, POST records the action and answers `answer`. */
function sheet(
	get: () => Snapshot,
	answer: (a: Action) => unknown = () => ({ ok: true, version: 'v' })
) {
	const sent: Action[] = [];
	const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
		if (init?.method === 'POST') {
			const a = JSON.parse(JSON.parse(String(init.body)).payload) as Action;
			sent.push(a);
			return json(answer(a));
		}
		return json(get());
	});
	return { sent, fetcher: fetcher as unknown as typeof fetch };
}

function env(on: boolean) {
	const db = memoryD1();
	return {
		DB: db,
		SHEET_SECRET: 's'.repeat(64),
		SHEET_URL: 'https://script.example/exec',
		...(on ? { CREATIVE_IN_HUB: 'on' } : {})
	};
}

const rows = (db: ReturnType<typeof memoryD1>, sql: string) => db.raw.prepare(sql).all();

describe('switch off: the Sheet is the master, the tables follow it', () => {
	it('the pull fills the tables from the Sheet and the mirror is the Sheet exactly', async () => {
		const e = env(false);
		const s = sheet(snap);
		await syncFromSheet(e, { fetcher: s.fetcher });
		const state = await readCreative(e.DB);
		expect(state.slots.get('2026-11-22|photo')).toBe('Casey');
		expect(state.slots.get('2026-11-22|video')).toBe('Taylor');
		expect(state.marks.get('Morgan Example|photo')).toBe('Trained');
		// The mirror is untouched by the hub: what the Sheet sent.
		const first = await getService(e.DB, '2026-11-22');
		expect(first?.slots.photo).toBe('Casey');
		expect((await getMeta(e.DB))?.creativeStamp).toBe('');
		expect((await readOverlap(e.DB))?.total).toBe(0);
	});

	it('the import is idempotent, archives (never deletes) and follows later Sheet edits', async () => {
		const db = memoryD1();
		const a = snap();
		a.people[0].creativeRota = true;
		a.people[11].creativeRota = true; // Drew: Paused, so Creative only: a contact record
		await importCreative(db, a);
		expect(await importCreative(db, a)).toEqual({ members: 0, contacts: 0, slots: 0, marks: 0 });
		expect(rows(db, `SELECT rota, full, email FROM creative_contacts`)).toEqual([
			{ rota: 'Drew', full: 'Drew Example', email: 'drew@example.com' }
		]);
		const b = snap();
		b.people[11].creativeRota = true;
		b.services[0].slots.photo = 'Morgan';
		const counts = await importCreative(db, b);
		expect(counts).toMatchObject({ members: 1, slots: 1 });
		const members = rows(db, `SELECT rota, archived_at FROM creative_members ORDER BY rota`) as {
			rota: string;
			archived_at: string | null;
		}[];
		expect(members.find((m) => m.rota === 'Sam')?.archived_at).toBeTruthy();
		expect((await readCreative(db)).slots.get('2026-11-22|photo')).toBe('Morgan');
	});

	it('Creative writes still go to the Sheet, and "moved" reads as not saved', async () => {
		const e = env(false);
		await syncFromSheet(e, { fetcher: sheet(snap).fetcher });
		const s = sheet(snap, () => ({ ok: false, reason: 'moved', message: 'kept in the hub' }));
		const r = await callAction(
			e,
			{
				action: 'setSlot',
				by: 'Pat',
				id: '2026-11-29',
				slot: 'video',
				value: 'Taylor',
				expected: ''
			},
			s.fetcher
		);
		expect(s.sent).toHaveLength(1);
		expect(r).toMatchObject({ ok: false, reason: 'moved' });
		expect((await readCreative(e.DB)).slots.get('2026-11-29|video')).toBe('');
	});

	it('a Creative-only contact record does not sign in while the switch is off', async () => {
		const e = env(false);
		await syncFromSheet(e, { fetcher: sheet(snap).fetcher });
		await addCreativeContact(e.DB, 'Pat', { full: 'Quinn Example', email: 'quinn@example.com' });
		await syncFromSheet(e, { fetcher: sheet(snap).fetcher, force: true });
		expect(await accessByEmail(e.DB, 'quinn@example.com', '')).toBeNull();
	});
});

describe('switch on: the hub is the only writer', () => {
	async function ready() {
		const off = env(false);
		await syncFromSheet(off, { fetcher: sheet(snap).fetcher }); // the import, while off
		const e = { ...off, CREATIVE_IN_HUB: 'on' };
		return e;
	}

	it('setSlot for Photo or Video is answered by the hub with the guarded shape, never the Sheet', async () => {
		const e = await ready();
		const s = sheet(snap);
		const put = (value: string, expected?: string) =>
			callAction(
				e,
				{ action: 'setSlot', by: 'Pat', id: '2026-11-29', slot: 'video', value, expected },
				s.fetcher
			);
		expect(await put('Taylor', '')).toEqual({ ok: true, version: 'hub' });
		expect(await put('Casey', '')).toMatchObject({ ok: false, reason: 'stale', current: 'Taylor' });
		expect(await put('Nobody Here', 'Taylor')).toMatchObject({ ok: false, reason: 'invalid' });
		expect(s.sent).toHaveLength(0);
		// AV slots still go to the Sheet.
		await callAction(
			e,
			{
				action: 'setSlot',
				by: 'Pat',
				id: '2026-11-29',
				slot: 'tradSound',
				value: 'Pat',
				expected: ''
			},
			s.fetcher
		);
		expect(s.sent.map((a) => a.action)).toEqual(['setSlot']);
		const audit = rows(e.DB, `SELECT detail FROM audit WHERE action = 'creative:slot'`) as {
			detail: string;
		}[];
		expect(audit.map((r) => JSON.parse(r.detail))).toEqual([{ id: '2026-11-29', slot: 'video' }]);
	});

	it('the pull lays the hub over the Sheet, stops importing, and lists the differences', async () => {
		const e = await ready();
		await callAction(e, {
			action: 'setSlot',
			by: 'Pat',
			id: '2026-11-22',
			slot: 'photo',
			value: 'Morgan',
			expected: 'Casey'
		});
		// The Sheet's frozen column still says Casey; the import must not run.
		await syncFromSheet(e, { fetcher: sheet(snap).fetcher });
		expect((await getService(e.DB, '2026-11-22'))?.slots.photo).toBe('Morgan');
		expect((await readCreative(e.DB)).slots.get('2026-11-22|photo')).toBe('Morgan');
		const overlap = await readOverlap(e.DB);
		expect(overlap?.total).toBe(1);
		expect(overlap?.diffs[0]).toMatchObject({ kind: 'slot', sheet: 'Casey', hub: 'Morgan' });
		expect(overlap?.hubSince).toBeTruthy();
		// A hub edit alone (Sheet unchanged) still rewrites the mirror at the next pull.
		await callAction(e, {
			action: 'setSlot',
			by: 'Pat',
			id: '2026-11-22',
			slot: 'photo',
			value: 'Taylor',
			expected: 'Morgan'
		});
		expect((await syncFromSheet(e, { fetcher: sheet(snap).fetcher })).changed).toBe(true);
		expect((await getService(e.DB, '2026-11-22'))?.slots.photo).toBe('Taylor');
	});

	it('going back: switched off after being on, the import stays off', async () => {
		const e = await ready();
		await callAction(e, {
			action: 'setSlot',
			by: 'Pat',
			id: '2026-11-22',
			slot: 'photo',
			value: 'Morgan',
			expected: 'Casey'
		});
		await syncFromSheet(e, { fetcher: sheet(snap).fetcher });
		const off = { ...e, CREATIVE_IN_HUB: undefined };
		await syncFromSheet(off, { fetcher: sheet(snap).fetcher, force: true });
		expect((await readCreative(e.DB)).slots.get('2026-11-22|photo')).toBe('Morgan');
		expect((await getService(e.DB, '2026-11-22'))?.slots.photo).toBe('Casey'); // the Sheet again
		expect((await readOverlap(e.DB))?.total).toBe(1);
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
		await syncFromSheet(e, { fetcher: sheet(snap).fetcher });
		const casey = (await listTraining(e.DB)).find((t) => t.name === 'Casey Example');
		expect(casey?.video).toBe('Trained');
	});

	it('Creative rota membership is the hub, with expected', async () => {
		const e = await ready();
		const s = sheet(snap);
		const r = await callAction(
			e,
			{
				action: 'setRosterField',
				by: 'Pat',
				name: 'Jamie',
				field: 'creativeRota',
				value: 'Yes',
				expected: ''
			},
			s.fetcher
		);
		expect(r.ok).toBe(true);
		expect(s.sent).toHaveLength(0);
		await syncFromSheet(e, { fetcher: sheet(snap).fetcher });
		expect((await listPeople(e.DB)).find((p) => p.rota === 'Jamie')?.creativeRota).toBe(true);
		// Other Roster fields still go to the Sheet.
		await callAction(
			e,
			{
				action: 'setRosterField',
				by: 'Pat',
				name: 'Jamie',
				field: 'maxPerMonth',
				value: '2',
				expected: ''
			},
			s.fetcher
		);
		expect(s.sent).toHaveLength(1);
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
		await syncFromSheet(e, { fetcher: sheet(snap).fetcher });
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

	it('"I can\'t make it" tells the Sheet only the AV jobs and frees Photo here', async () => {
		const e = await ready();
		const s = sheet(snap);
		const r = await callAction(
			e,
			{ action: 'cantMakeIt', by: 'Casey', id: '2026-11-29', expected: 'photo' },
			s.fetcher
		);
		expect(r.ok).toBe(true);
		expect(s.sent).toEqual([expect.objectContaining({ action: 'cantMakeIt', expected: '' })]);
		expect((await readCreative(e.DB)).slots.get('2026-11-29|photo')).toBe('');
		// Refused by the Sheet: nothing is freed.
		const no = sheet(snap, () => ({ ok: false, reason: 'locked' }));
		await callAction(e, {
			action: 'setSlot',
			by: 'Pat',
			id: '2026-11-29',
			slot: 'photo',
			value: 'Casey',
			expected: ''
		});
		expect(
			(
				await callAction(
					e,
					{ action: 'cantMakeIt', by: 'Casey', id: '2026-11-29', expected: 'photo' },
					no.fetcher
				)
			).ok
		).toBe(false);
		expect((await readCreative(e.DB)).slots.get('2026-11-29|photo')).toBe('Casey');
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
		await syncFromSheet(e, { fetcher: sheet(snap).fetcher });
		const ics = (await buildFeed(e.DB, 'Taylor', '2026-12-06', new Date('2026-12-06T12:00:00Z')))!;
		expect(ics).toContain('Video');
		expect(ics).toContain('20261213');
	});
});

describe('compareCreative', () => {
	it('is empty when the tables match the Sheet', async () => {
		const db = memoryD1();
		await importCreative(db, snap());
		expect(compareCreative(snap(), await readCreative(db))).toEqual([]);
	});
});
