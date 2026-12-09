// Draft Rota writes (contract 1.9): a cell edit goes as setDraftCell with `expected`; "Copy into the
// Schedule" sends only the one named action with a checked argument; refusals are worded, audited,
// and never refresh. The hub answers from `av_draft` and the Sunday rows.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { parseEdit, runEdit } from './admin-actions';
import { runApplyDraft, type DraftRunDeps } from './draft-run';
import { draftData, logsData } from './admin-data';
import { upsertSnapshot } from './db';
import { seedRota } from './rota-seed.testutil';
import type { Snapshot } from '#lib/rota-types.js';
import fixture from '../../../fixtures/snapshot.json';

const snapWith = (extra?: (s: Snapshot) => void) => {
	const s = structuredClone(fixture) as unknown as Snapshot;
	// A Schedule row the draft's 24 January and 31 January rows can land on.
	for (const id of ['2027-01-24', '2027-01-31']) {
		s.services.push({
			id,
			date: id,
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
	}
	extra?.(s);
	return s;
};

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

function form(fields: Record<string, string>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) f.set(k, v);
	return f;
}

const deps = (refresh = vi.fn(async () => undefined)): DraftRunDeps => ({
	env: { DB: db },
	db,
	refresh
});
const audits = () =>
	db.raw
		.prepare(`SELECT who, action, detail FROM audit WHERE action <> 'sync' ORDER BY rowid`)
		.all() as {
		who: string;
		action: string;
	}[];

describe('a Draft Rota cell', () => {
	it('parses to setDraftCell with expected, for a job, standby or learning', () => {
		const f = form({ id: '2027-01-03', slot: 'tradSound', value: 'Pat', expected: '' });
		const p = parseEdit('draft', f, 'Josh');
		expect(p).toEqual({
			action: {
				action: 'setDraftCell',
				by: 'Josh',
				id: '2027-01-03',
				slot: 'tradSound',
				value: 'Pat',
				expected: ''
			},
			key: 'draft:2027-01-03:tradSound',
			value: 'Pat'
		});
		expect('action' in parseEdit('draft', form({ id: 'x', slot: 'standby', value: '' }), 'J')).toBe(
			true
		);
	});

	it('refuses anything that is not a draft cell (away, note, Photo) before the Sheet sees it', () => {
		for (const slot of ['away', 'note', 'photo', '']) {
			expect('error' in parseEdit('draft', form({ id: 'x', slot, value: 'Pat' }), 'Josh')).toBe(
				true
			);
		}
	});

	it('a stale cell keeps the chosen value and says what the draft holds', async () => {
		await seedRota(db, snapWith());
		const out = await runEdit(
			'draft',
			form({ id: '2027-01-24', slot: 'tradSound', value: 'Pat', expected: 'Lee' }),
			'Josh',
			deps()
		);
		expect(out.ok).toBe(false);
		if (!out.ok) {
			expect(out.message).toContain('"Jordan"');
			expect(out.value).toBe('Pat');
		}
		const row = db.raw.prepare(`SELECT trad_sound FROM av_draft WHERE row_id = '2027-01-24'`).get();
		expect({ ...row }).toEqual({ trad_sound: 'Jordan' });
	});

	it('a matching expected writes the cell, audits it and refreshes', async () => {
		await seedRota(db, snapWith());
		const refresh = vi.fn(async () => undefined);
		const out = await runEdit(
			'draft',
			form({ id: '2027-01-24', slot: 'tradSound', value: 'Pat', expected: 'Jordan' }),
			'Josh',
			deps(refresh)
		);
		expect(out.ok).toBe(true);
		expect(refresh).toHaveBeenCalledTimes(1);
		const row = db.raw.prepare(`SELECT trad_sound FROM av_draft WHERE row_id = '2027-01-24'`).get();
		expect({ ...row }).toEqual({ trad_sound: 'Pat' });
		expect(audits().map((x) => x.action)).toEqual(['setDraftCell']);
	});
});

describe('copy into the Schedule', () => {
	const sundayRow = (id: string) =>
		({
			...db.raw
				.prepare(`SELECT trad_stream, trad_sound FROM av_sundays WHERE service_id = ?`)
				.get(id)
		}) as { trad_stream: string; trad_sound: string };

	it('copies the hub draft into blank cells up to a date from today on, or the whole draft', async () => {
		await seedRota(db, snapWith());
		const refresh = vi.fn(async () => undefined);
		const first = await runApplyDraft(
			form({ until: '2027-01-24' }),
			'Sam',
			deps(refresh),
			'2026-12-02'
		);
		expect(first.ok).toBe(true);
		expect(sundayRow('2027-01-24')).toEqual({ trad_stream: 'Sam', trad_sound: 'Jordan' });
		expect(sundayRow('2027-01-31')).toEqual({ trad_stream: '', trad_sound: '' });

		const rest = await runApplyDraft(form({ until: '' }), 'Sam', deps(refresh), '2026-12-02');
		expect(rest.ok).toBe(true);
		expect(sundayRow('2027-01-31')).toEqual({ trad_stream: 'Pat', trad_sound: 'Morgan' });
		expect(refresh).toHaveBeenCalledTimes(2);
		expect(audits().map((x) => x.action)).toEqual(['applyDraft', 'applyDraft']);
	});

	it('never replaces a job someone already holds', async () => {
		await seedRota(
			db,
			snapWith((s) => {
				s.services.find((x) => x.id === '2027-01-24')!.slots.tradSound = 'Casey';
			})
		);
		expect((await runApplyDraft(form({}), 'Sam', deps(), '2026-12-02')).ok).toBe(true);
		expect(sundayRow('2027-01-24').trad_sound).toBe('Casey');
		expect(sundayRow('2027-01-24').trad_stream).toBe('Sam');
	});

	it('refuses a past or malformed date', async () => {
		await seedRota(db, snapWith());
		for (const until of ['2026-11-29', '31/01/2027']) {
			expect((await runApplyDraft(form({ until }), 'Sam', deps(), '2026-12-02')).ok).toBe(false);
		}
		expect(sundayRow('2027-01-24')).toEqual({ trad_stream: '', trad_sound: '' });
		expect(audits()).toEqual([]);
	});

	it('with no saved draft it says so, audits the refusal and does not refresh', async () => {
		await seedRota(
			db,
			snapWith((s) => {
				s.draft = [];
				delete s.draftMeta;
			})
		);
		const refresh = vi.fn(async () => undefined);
		const out = await runApplyDraft(form({}), 'Sam', deps(refresh), '2026-12-02');
		expect(out).toMatchObject({ ok: false, status: 404 });
		expect(refresh).not.toHaveBeenCalled();
		expect(audits().map((x) => x.action)).toEqual(['applyDraft:refused']);
	});
});

describe('the 1.9 snapshot in D1', () => {
	it('stores the three new logs and draftMeta, and an older Sheet leaves them empty', async () => {
		const snap = structuredClone(fixture) as unknown as Snapshot;
		await upsertSnapshot(db, snap);
		expect((await draftData(db)).draftMeta).toBeNull();
		expect((await logsData(db)).logs.checkins).toEqual([]);

		snap.logs.checkins = [{ submitted: '2026-11-01', name: 'Pat', away: '', note: 'Hi' }];
		snap.logs.availability = [{ submitted: '2026-11-02', name: 'Pat', dates: 'Dec 20' }];
		snap.draftMeta = {
			filledAt: '2026-12-01T12:00:00.000Z',
			until: '2027-01-31',
			open: [{ day: 'Sun Jan 3', service: 'Traditional', job: 'Camera', why: 'Nobody free' }]
		};
		await upsertSnapshot(db, snap);
		expect((await draftData(db)).draftMeta).toEqual(snap.draftMeta);
		const logs = (await logsData(db)).logs;
		expect(logs.checkins).toEqual(snap.logs.checkins);
		expect(logs.availability).toEqual(snap.logs.availability);
		expect(logs.trainings).toEqual([]);
	});
});
