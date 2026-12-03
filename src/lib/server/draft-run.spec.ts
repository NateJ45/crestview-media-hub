// Draft Rota writes (contract 1.9): a cell edit goes as setDraftCell with `expected`; "Make a new
// draft" and "Copy into the Schedule" send only the two named actions with a checked argument;
// refusals are worded, audited, and never refresh.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { parseEdit, runEdit } from './admin-actions';
import { runApplyDraft, runFillDraft, type DraftRunDeps } from './draft-run';
import { draftData, logsData } from './admin-data';
import { upsertSnapshot } from './db';
import type { Snapshot } from '#lib/rota-types.js';
import fixture from '../../../fixtures/snapshot.json';

const SHEET = { SHEET_URL: 'https://script.example/exec', SHEET_SECRET: 'test-secret' };

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

function form(fields: Record<string, string>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) f.set(k, v);
	return f;
}

function sheet(...replies: unknown[]) {
	const sent: Record<string, unknown>[] = [];
	let i = 0;
	const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
		const body = JSON.parse(String(init?.body)) as { payload: string };
		sent.push(JSON.parse(body.payload));
		const reply = replies[Math.min(i++, replies.length - 1)];
		return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } });
	}) as unknown as typeof fetch;
	return { sent, fetcher };
}
const OK = { ok: true, version: 'v2' };
const deps = (fetcher: typeof fetch, refresh = vi.fn(async () => undefined)): DraftRunDeps => ({
	env: SHEET,
	db,
	fetcher,
	refresh
});
const audits = () =>
	db.raw.prepare(`SELECT who, action, detail FROM audit ORDER BY rowid`).all() as {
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

	it('a stale cell keeps the chosen value and says what the Sheet holds', async () => {
		const { fetcher } = sheet({ ok: false, reason: 'stale', current: 'Lee' });
		const out = await runEdit(
			'draft',
			form({ id: 'x', slot: 'tradCamera', value: 'Pat', expected: '' }),
			'Josh',
			deps(fetcher)
		);
		expect(out.ok).toBe(false);
		if (!out.ok) expect(out.message).toContain('"Lee"');
	});
});

describe('make a new draft', () => {
	it('sends fillDraft, with weeks only when given, then refreshes', async () => {
		const { sent, fetcher } = sheet(OK);
		const refresh = vi.fn(async () => undefined);
		expect((await runFillDraft(form({ weeks: '' }), 'Josh', deps(fetcher, refresh))).ok).toBe(true);
		expect((await runFillDraft(form({ weeks: '12' }), 'Josh', deps(fetcher, refresh))).ok).toBe(
			true
		);
		expect(sent).toEqual([
			{ action: 'fillDraft', by: 'Josh' },
			{ action: 'fillDraft', by: 'Josh', weeks: 12 }
		]);
		expect(refresh).toHaveBeenCalledTimes(2);
		expect(audits().map((a) => a.action)).toEqual(['fillDraft', 'fillDraft']);
	});

	it('refuses weeks outside 1 to 80 without calling the Sheet', async () => {
		const { sent, fetcher } = sheet(OK);
		for (const weeks of ['0', '81', '2.5', 'soon']) {
			const out = await runFillDraft(form({ weeks }), 'Josh', deps(fetcher));
			expect(out.ok).toBe(false);
		}
		expect(sent).toEqual([]);
	});

	it('a Sheet without 1.9 says so, audits the refusal and does not refresh', async () => {
		const { fetcher } = sheet({ ok: false, reason: 'unknown_action' });
		const refresh = vi.fn(async () => undefined);
		const out = await runFillDraft(form({}), 'Josh', deps(fetcher, refresh));
		expect(out).toMatchObject({ ok: false, status: 503 });
		if (!out.ok) expect(out.message).toContain('not been updated');
		expect(refresh).not.toHaveBeenCalled();
		expect(audits().map((a) => a.action)).toEqual(['fillDraft:refused']);
	});
});

describe('copy into the Schedule', () => {
	it('sends applyDraft with a date from today on, or none', async () => {
		const { sent, fetcher } = sheet(OK);
		await runApplyDraft(form({ until: '2027-01-31' }), 'Josh', deps(fetcher), '2026-12-02');
		await runApplyDraft(form({ until: '' }), 'Josh', deps(fetcher), '2026-12-02');
		expect(sent).toEqual([
			{ action: 'applyDraft', by: 'Josh', until: '2027-01-31' },
			{ action: 'applyDraft', by: 'Josh' }
		]);
	});

	it('refuses a past or malformed date', async () => {
		const { sent, fetcher } = sheet(OK);
		for (const until of ['2026-11-29', '31/01/2027']) {
			expect((await runApplyDraft(form({ until }), 'Josh', deps(fetcher), '2026-12-02')).ok).toBe(
				false
			);
		}
		expect(sent).toEqual([]);
	});

	it('a busy Sheet is a calm try again', async () => {
		const { fetcher } = sheet({ ok: false, reason: 'locked' });
		const out = await runApplyDraft(form({}), 'Josh', deps(fetcher), '2026-12-02');
		expect(out).toMatchObject({ ok: false, status: 409 });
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
