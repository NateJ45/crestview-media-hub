// The Draft Rota in the hub (migration 0197, docs/REFERENCE.md "Draft rota helper"): the one-time
// import, setDraftCell's guarded write, applyDraft reading the hub's draft, and the pull laying it
// over the mirror. Placeholder names only (fixtures/snapshot.json); never a real Sheet.
import { describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { draftData } from './admin-data';
import { callAction } from './sheet';
import { syncFromSheet } from './sync';
import { hubAvAction, importAv, importAvDraft, readAvDraft } from './av-rota';

const NOW = new Date('2026-12-09T15:00:00Z');
type Db = ReturnType<typeof memoryD1>;

const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	s.draftMeta = {
		filledAt: '2026-11-08T20:19:32.643Z',
		until: '2027-02-28',
		open: [{ day: 'Sun 24 Jan', service: 'Traditional', job: 'Camera', why: 'Nobody free' }]
	};
	return s;
};

async function ready(s = snap()) {
	const db = memoryD1();
	await importAv(db, s, new Date('2026-12-01T00:00:00Z'));
	return db;
}
const run = (db: Db, a: Action) => hubAvAction(db, a, NOW);
const draftCell = (db: Db, id: string, col: string) =>
	(db.raw.prepare(`SELECT ${col} AS v FROM av_draft WHERE row_id = ?`).get(id) as { v: string }).v;
const history = (db: Db) =>
	(
		db.raw
			.prepare(`SELECT who, row_id, field, old_value, new_value FROM av_draft_history ORDER BY id`)
			.all() as Record<string, string>[]
	).map((r) => ({ ...r }));
const cell = (row: string, slot: string, value: string, expected?: string): Action => ({
	action: 'setDraftCell',
	by: 'Sam',
	id: row,
	slot: slot as 'tradSound',
	value,
	...(expected === undefined ? {} : { expected })
});

describe('importAvDraft', () => {
	it('copies the Sheet draft and its meta once, word for word, and never again', async () => {
		const db = memoryD1();
		const s = snap();
		expect(await readAvDraft(db)).toBeNull();
		expect(await importAvDraft(db, s, NOW)).toBe(s.draft.length);
		const d = (await readAvDraft(db))!;
		expect(d.rows).toEqual(s.draft);
		expect(d.meta).toEqual(s.draftMeta);

		// The Sheet's tab changes later: the hub's draft does not follow it.
		const later = snap();
		later.draft[0].slots.tradSound = 'Robin';
		later.draft.push({ ...later.draft[0], id: '2099-01-04', date: '2099-01-04' });
		expect(await importAvDraft(db, later, NOW)).toBeNull();
		expect((await readAvDraft(db))!.rows).toEqual(s.draft);
	});

	it('marks an empty draft as imported too, so an old tab never comes back', async () => {
		const db = memoryD1();
		const s = snap();
		s.draft = [];
		delete s.draftMeta;
		expect(await importAvDraft(db, s, NOW)).toBe(0);
		expect(await readAvDraft(db)).toEqual({
			rows: [],
			meta: { filledAt: null, until: null, open: [] }
		});
		expect(await importAvDraft(db, snap(), NOW)).toBeNull();
	});
});

describe('setDraftCell in the hub', () => {
	it('writes one cell with a history row, and refuses a stale expected', async () => {
		const db = await ready();
		await importAvDraft(db, snap(), NOW);
		expect(await run(db, cell('2027-01-24', 'tradSound', 'Pat', 'Jordan'))).toEqual({
			ok: true,
			version: 'hub'
		});
		expect(draftCell(db, '2027-01-24', 'trad_sound')).toBe('Pat');
		expect(history(db)).toEqual([
			{
				who: 'Sam',
				row_id: '2027-01-24',
				field: 'trad_sound',
				old_value: 'Jordan',
				new_value: 'Pat'
			}
		]);
		// Someone else changed it first: refused with what the draft holds now.
		expect(await run(db, cell('2027-01-24', 'tradSound', 'Pat', 'Jordan'))).toEqual({
			ok: false,
			reason: 'stale',
			current: 'Pat'
		});
		expect(draftCell(db, '2027-01-24', 'trad_sound')).toBe('Pat');
		// Standby and Learning take anyone on the rota, or "—".
		expect(await run(db, cell('2027-01-24', 'standby', 'Casey'))).toMatchObject({ ok: true });
		expect(await run(db, cell('2027-01-24', 'learning', '—'))).toMatchObject({ ok: true });
		expect(draftCell(db, '2027-01-24', 'standby')).toBe('Casey');
		// The Schedule is never touched by a draft edit.
		expect(history(db)).toHaveLength(3);
		const schedule = db.raw
			.prepare(`SELECT count(*) AS n FROM av_history WHERE source = 'hub'`)
			.get() as { n: number };
		expect(schedule.n).toBe(0);
	});

	it('refuses a name off the pick list, a cell it does not own and a row it does not have', async () => {
		const db = await ready();
		await importAvDraft(db, snap(), NOW);
		expect(await run(db, cell('2027-01-24', 'tradSound', 'Nobody'))).toMatchObject({
			ok: false,
			reason: 'invalid'
		});
		expect(await run(db, cell('2027-01-24', 'photo', 'Sam'))).toMatchObject({
			ok: false,
			reason: 'invalid'
		});
		expect(await run(db, cell('2099-01-01', 'tradSound', ''))).toMatchObject({
			ok: false,
			reason: 'not_found'
		});
		expect(history(db)).toEqual([]);
	});

	it('before the import there is no draft to change', async () => {
		const db = await ready();
		expect(await run(db, cell('2027-01-24', 'tradSound', ''))).toMatchObject({
			ok: false,
			reason: 'not_found'
		});
		expect(await run(db, { action: 'applyDraft', by: 'Sam' })).toMatchObject({
			ok: false,
			reason: 'not_found'
		});
	});

	it('applyDraft copies the hub draft, including a cell just changed, never the Sheet tab', async () => {
		const s = snap();
		s.services.push({
			id: '2027-01-24',
			date: '2027-01-24',
			special: false,
			note: '',
			slots: {
				tradStream: '',
				tradSound: '',
				tradPro: '',
				tradCamera: '',
				contSound: '',
				contPro: ''
			},
			away: [],
			standby: '',
			learning: ''
		});
		const db = await ready(s);
		await importAvDraft(db, s, NOW);
		await run(db, cell('2027-01-24', 'tradSound', 'Pat', 'Jordan'));
		// The mirror's Sheet copy says otherwise; it is not read.
		db.raw.exec(`UPDATE draft SET trad_sound = 'Robin'`);
		expect(await run(db, { action: 'applyDraft', by: 'Sam', until: '2027-01-31' })).toMatchObject({
			ok: true
		});
		const row = db.raw
			.prepare(`SELECT trad_stream, trad_sound FROM av_sundays WHERE service_id = '2027-01-24'`)
			.get();
		expect({ ...row }).toEqual({ trad_stream: 'Sam', trad_sound: 'Pat' });
	});
});

describe('the pull and the routing', () => {
	const sheetEnv = (db: Db, on: boolean) => ({
		DB: db,
		SHEET_SECRET: 's'.repeat(64),
		SHEET_URL: 'https://script.example/exec',
		...(on ? { AV_IN_HUB: 'on' } : {})
	});
	const serves = (s: () => Snapshot) =>
		vi.fn(
			async () =>
				new Response(JSON.stringify(s()), { headers: { 'content-type': 'application/json' } })
		) as unknown as typeof fetch;

	it('off: no import, and setDraftCell still goes to the Sheet', async () => {
		const db = memoryD1();
		await syncFromSheet(sheetEnv(db, false), { fetcher: serves(snap) });
		expect(await readAvDraft(db)).toBeNull();
		const fetcher = vi.fn(
			async () => new Response(JSON.stringify({ ok: true, version: 'v' }))
		) as unknown as typeof fetch;
		await callAction(sheetEnv(db, false), cell('2027-01-24', 'tradSound', ''), fetcher);
		expect(fetcher).toHaveBeenCalledTimes(1);
	});

	it('on: the first pull imports, edits stay in the hub and reach the mirror', async () => {
		const db = memoryD1();
		await syncFromSheet(sheetEnv(db, false), { fetcher: serves(snap) });
		const on = sheetEnv(db, true);
		await syncFromSheet(on, { fetcher: serves(snap) });
		expect((await readAvDraft(db))!.rows).toEqual(snap().draft);

		const fetcher = vi.fn() as unknown as typeof fetch;
		expect(await callAction(on, cell('2027-01-24', 'tradSound', 'Pat', 'Jordan'), fetcher)).toEqual(
			{ ok: true, version: 'hub' }
		);
		expect(fetcher).not.toHaveBeenCalled();

		// The Sheet's frozen tab says something else: the mirror shows the hub's draft.
		const sheet = () => {
			const s = snap();
			s.draft[0].slots.tradSound = 'Robin';
			s.draftMeta = { filledAt: null, until: null, open: [] };
			return s;
		};
		await syncFromSheet(on, { fetcher: serves(sheet) });
		const shown = await draftData(db);
		expect(shown.draft.find((d) => d.id === '2027-01-24')?.slots.tradSound).toBe('Pat');
		expect(shown.draftMeta).toEqual(snap().draftMeta);
	});
});
