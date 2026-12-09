// The coordinator area: every load's data, every edit action (success, refusal, bad input,
// Sheet unreachable), the role check on actions, and the cell edit state on the page.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { SERVICE_SLOT_KEYS, type Snapshot } from '#lib/rota-types.js';
import { CellEdits } from '#lib/admin-cells.svelte.js';
import { cellKey, shown } from '#lib/admin-info.js';
import { currentAdminPage } from '../../routes/(admin)/admin/nav.js';
import { dateParts, fmtAgo, fmtDay, rowLabel } from '../../routes/(admin)/admin/format.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { seedChecklists } from './checklists.testutil';
import {
	checklistsData,
	draftData,
	logsData,
	overviewData,
	recentSignIns,
	rosterData,
	scheduleData,
	setupData,
	trainingData
} from './admin-data';
import { parseEdit, runEdit } from './admin-actions';
import { editActions } from './admin-route';

const TODAY = '2026-11-21';
const SHEET = { SHEET_URL: 'https://script.example/exec', SHEET_SECRET: 'test-secret' };

let db: ReturnType<typeof memoryD1>;
let snap: Snapshot;

beforeEach(async () => {
	db = memoryD1();
	snap = structuredClone(fixture) as Snapshot;
	await upsertSnapshot(db, snap);
	await seedChecklists(db);
});

function form(fields: Record<string, string>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) f.set(k, v);
	return f;
}

/** A fake Apps Script: records each action payload and answers with `reply`. */
function sheet(reply: unknown) {
	const sent: Record<string, unknown>[] = [];
	const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
		const body = JSON.parse(String(init?.body)) as { payload: string };
		sent.push(JSON.parse(body.payload));
		return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } });
	}) as unknown as typeof fetch;
	return { sent, fetcher };
}

function addSession(email: string, updatedAt: string | number) {
	const id = `u-${email}`;
	db.raw
		.prepare(
			`INSERT OR IGNORE INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)`
		)
		.run(id, email, email, '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z');
	db.raw
		.prepare(
			`INSERT INTO "session" (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, ?, ?, ?, ?, ?)`
		)
		.run(`s-${Math.random()}`, '2027-05-01', `t-${Math.random()}`, '2026-11-01', updatedAt, id);
}

describe('loads', () => {
	it('overview: open slots for 8 weeks grouped by Sunday, and who signed in', async () => {
		addSession('pat@example.com', '2026-11-20T15:00:00.000Z');
		addSession('pat@example.com', '2026-11-21T09:00:00.000Z');
		addSession('jordan@example.com', Date.parse('2026-11-19T12:00:00Z'));
		addSession('stranger@example.com', '2026-11-21T10:00:00.000Z');
		const d = await overviewData(db, TODAY);

		const end = '2027-01-15';
		const expected = snap.services
			.filter((s) => s.date >= TODAY && s.date <= end)
			.flatMap((s) =>
				SERVICE_SLOT_KEYS.filter((k) => s.slots[k] === '').map((k) => `${s.id}:${k}`)
			);
		expect(expected.length).toBeGreaterThan(0);
		expect(d.openCount).toBe(expected.length);
		expect(d.weeks.flatMap((w) => w.slots.map((s) => `${s.id}:${s.slot}`))).toEqual(expected);
		expect(new Set(d.weeks.map((w) => w.date)).size).toBe(d.weeks.length);
		expect(d.onRotaCount).toBe(snap.people.filter((p) => p.status === 'On rota').length);
		// Newest first, one row per person, accounts not on the Roster left out.
		expect(d.signIns).toEqual([
			{ rota: 'Pat', lastSeen: '2026-11-21T09:00:00.000Z' },
			{ rota: 'Jordan', lastSeen: '2026-11-19T12:00:00.000Z' }
		]);
	});

	it('leaves today out of the charts and the gaps once its services are over', async () => {
		const sunday = snap.services.find((s) => s.date >= TODAY && !s.special)!.date;
		const d = await overviewData(db, sunday, `${sunday}T23:00:00.000Z`);
		expect(d.weekStats.map((w) => w.date)).not.toContain(sunday);
		expect(d.weekStats.reduce((n, w) => n + w.open, 0)).toBe(d.openCount);
	});

	it('overview charts: per-week and per-job counts add up, training by job, recent changes', async () => {
		addSession('pat@example.com', '2026-11-20T15:00:00.000Z');
		addSession('jordan@example.com', '2026-10-30T12:00:00.000Z');
		const d = await overviewData(db, TODAY);

		expect(d.weekStats.length).toBeGreaterThan(0);
		expect(d.weekStats.map((w) => w.date)).toEqual([...new Set(d.weekStats.map((w) => w.date))]);
		for (const w of d.weekStats) expect(w.filled + w.open).toBe(w.needed);
		expect(d.weekStats.reduce((n, w) => n + w.open, 0)).toBe(d.openCount);
		expect(d.jobStats.map((j) => j.job)).toEqual(['Sound', 'ProPresenter', 'Stream', 'Camera']);
		expect(d.jobStats.reduce((n, j) => n + j.needed, 0)).toBe(
			d.weekStats.reduce((n, w) => n + w.needed, 0)
		);
		const soundTrained = snap.training.filter((t) => t.sound === 'Trained').length;
		expect(d.trainStats.find((t) => t.job === 'Sound')?.trained).toBe(soundTrained);
		expect(d.trainedCount).toBeGreaterThan(0);
		// Pat signed in this month, Jordan last month.
		expect(d.signedIn).toBe(2);
		expect(d.signedInThisMonth).toBe(1);
		expect(d.changes).toEqual((snap.logs.changes ?? []).slice(0, 6));
	});

	it('sign-ins accept epoch seconds too', async () => {
		addSession('sam@example.com', Date.parse('2026-11-18T08:00:00Z') / 1000);
		expect(await recentSignIns(db)).toEqual([
			{ rota: 'Sam', lastSeen: '2026-11-18T08:00:00.000Z' }
		]);
	});

	it('schedule: the next 8 weeks, names only of people on rota, and the Sheet choices', async () => {
		const d = await scheduleData(db, TODAY);
		expect(d.services.length).toBeGreaterThan(0);
		expect(d.services.every((s) => s.date >= TODAY && s.date <= '2027-01-15')).toBe(true);
		expect(d.names).not.toContain('Drew'); // Paused
		expect(d.names).toContain('Pat');
		expect(d.choices.slots.tradSound).toEqual(snap.choices.slots.tradSound);
		expect(d.services[0].away).toEqual(snap.services[0].away);
	});

	it('roster, training, checklists and setup come straight from the mirror', async () => {
		const r = await rosterData(db);
		expect(r.people.map((p) => p.rota)).toEqual(snap.people.map((p) => p.rota));
		expect(r.people[0].email).toBe(snap.people[0].email);

		const t = await trainingData(db);
		expect(t.training).toHaveLength(snap.training.length);
		expect(t.choices).toEqual(snap.choices.training);

		const c = await checklistsData(db);
		expect(c.checklists).toHaveLength(snap.checklists.length);
		expect(Array.isArray(c.checklists[0].steps)).toBe(true);

		const s = await setupData(db);
		expect(s.setup?.coordinators).toBe(snap.setup.coordinators);
	});

	it('training falls back to the three Sheet values when choices are missing', async () => {
		db.raw.prepare(`DELETE FROM meta WHERE key = 'choices'`).run();
		expect((await trainingData(db)).choices).toEqual(['Trained', 'Training', 'Not trained']);
	});

	it('draft rota rows keep their slots and away list', async () => {
		const d = await draftData(db);
		expect(d.draft.map((s) => s.id)).toEqual(snap.draft.map((s) => s.id));
		expect(d.draft[0].slots).toEqual(snap.draft[0].slots);
		expect(d.draft[0].away).toEqual(snap.draft[0].away);
	});

	it('logs: each kind newest first, at most 50', async () => {
		const many = Array.from({ length: 60 }, (_, i) => ({ submitted: `n${i}`, name: 'Sam' }));
		await upsertSnapshot(db, { ...snap, logs: { ...snap.logs, problems: many } });
		const d = await logsData(db);
		expect(d.logs.problems).toHaveLength(50);
		expect(d.logs.problems[0].submitted).toBe('n0');
		expect(d.logs.joins).toEqual(snap.logs.joins);
		expect(d.logs.swaps).toEqual(snap.logs.swaps);
		expect(d.logs.changes).toEqual(snap.logs.changes);
	});
});

describe('parseEdit', () => {
	it('builds each contract action with by and expected', () => {
		const id = '2026-11-29';
		expect(
			parseEdit('slot', form({ id, slot: 'tradSound', value: 'Pat', expected: '' }), 'Jordan')
		).toEqual({
			action: {
				action: 'setSlot',
				by: 'Jordan',
				id,
				slot: 'tradSound',
				value: 'Pat',
				expected: ''
			},
			key: cellKey.slot(id, 'tradSound'),
			value: 'Pat'
		});
		for (const [kind, action] of [
			['note', 'setNote'],
			['standby', 'setStandby'],
			['learning', 'setLearning']
		] as const) {
			const p = parseEdit(kind, form({ id, value: 'x', expected: 'y' }), 'Jordan');
			expect('action' in p && p.action).toEqual({
				action,
				by: 'Jordan',
				id,
				value: 'x',
				expected: 'y'
			});
		}
		const away = parseEdit('away', form({ id, person: 'Sam', away: 'false' }), 'Jordan');
		expect('action' in away && away.action).toEqual({
			action: 'setAway',
			by: 'Jordan',
			id,
			person: 'Sam',
			away: false
		});
		const tr = parseEdit(
			'training',
			form({ name: 'Pat Example', job: 'sound', value: 'Trained', expected: 'Training' }),
			'Jordan'
		);
		expect('action' in tr && tr.action).toEqual({
			action: 'setTraining',
			by: 'Jordan',
			name: 'Pat Example',
			job: 'sound',
			value: 'Trained',
			expected: 'Training'
		});
		// Photo and Video are hub-only: the Sheet has no column, so nothing is sent.
		for (const job of ['photo', 'video']) {
			expect(
				parseEdit('training', form({ name: 'Pat Example', job, value: 'Trained' }), 'Jordan')
			).toHaveProperty('error');
		}
	});

	it('refuses cells the Sheet does not have', () => {
		expect(parseEdit('slot', form({ id: 'x', slot: 'organ', value: '' }), 'J')).toHaveProperty(
			'error'
		);
		expect(parseEdit('note', form({ value: 'hi' }), 'J')).toHaveProperty('error');
		expect(parseEdit('away', form({ id: 'x', person: '' }), 'J')).toHaveProperty('error');
		expect(
			parseEdit('training', form({ name: 'Pat', job: 'organ', value: 'Trained' }), 'J')
		).toHaveProperty('error');
		expect(parseEdit('note', form({ id: 'x', value: 'a'.repeat(501) }), 'J')).toHaveProperty(
			'error'
		);
	});
});

describe('runEdit', () => {
	const slotForm = () =>
		form({ id: '2026-11-29', slot: 'tradSound', value: 'Pat', expected: 'Jordan' });

	it('sends the signed action, refreshes D1 and audits on success', async () => {
		const { sent, fetcher } = sheet({ ok: true, version: 'v2' });
		const refresh = vi.fn(async () => ({}));
		const out = await runEdit('slot', slotForm(), 'Sam', { env: SHEET, db, fetcher, refresh });
		expect(out).toEqual({ ok: true, key: 'slot:2026-11-29:tradSound', value: 'Pat' });
		expect(sent).toEqual([
			{
				action: 'setSlot',
				by: 'Sam',
				id: '2026-11-29',
				slot: 'tradSound',
				value: 'Pat',
				expected: 'Jordan'
			}
		]);
		expect(refresh).toHaveBeenCalledOnce();
		const row = db.raw.prepare(`SELECT who, action FROM audit ORDER BY id DESC`).get();
		expect(row).toEqual({ who: 'Sam', action: 'setSlot' });
	});

	it('on a stale refusal keeps the choice and says what the Sheet has now', async () => {
		const { fetcher } = sheet({ ok: false, reason: 'stale', current: 'Morgan' });
		const refresh = vi.fn(async () => ({}));
		const out = await runEdit('slot', slotForm(), 'Sam', { env: SHEET, db, fetcher, refresh });
		expect(out).toMatchObject({ ok: false, status: 409, value: 'Pat', current: 'Morgan' });
		expect(!out.ok && out.message).toContain('"Morgan"');
		expect(refresh).not.toHaveBeenCalled();
		const row = db.raw.prepare(`SELECT action FROM audit ORDER BY id DESC`).get();
		expect(row).toEqual({ action: 'setSlot:refused' });
	});

	it('reads an empty current slot as Needed, and other refusals in plain words', async () => {
		const stale = await runEdit('slot', slotForm(), 'Sam', {
			env: SHEET,
			db,
			fetcher: sheet({ ok: false, reason: 'stale', current: '' }).fetcher
		});
		expect(!stale.ok && stale.message).toContain('"Needed"');

		const cases: [string, number, string][] = [
			['invalid', 400, 'does not allow'],
			['forbidden', 403, 'cannot change'],
			['not_found', 404, 'no longer in the Sheet'],
			['locked', 503, 'busy']
		];
		for (const [reason, status, words] of cases) {
			const out = await runEdit('slot', slotForm(), 'Sam', {
				env: SHEET,
				db,
				fetcher: sheet({ ok: false, reason }).fetcher
			});
			expect(out).toMatchObject({ ok: false, status });
			expect(!out.ok && out.message).toContain(words);
		}
	});

	it('says nothing changed when the Sheet cannot be reached', async () => {
		const fetcher = vi.fn(async () => {
			throw new Error('network down');
		}) as unknown as typeof fetch;
		const out = await runEdit('note', form({ id: 'x', value: 'hi', expected: '' }), 'Sam', {
			env: SHEET,
			db,
			fetcher
		});
		expect(out).toMatchObject({ ok: false, status: 503, value: 'hi' });
		expect(!out.ok && out.message).toContain('nothing was changed');
	});

	it('in fixture mode (no Sheet) explains that nothing can be saved', async () => {
		const out = await runEdit('note', form({ id: 'x', value: 'hi' }), 'Sam', {
			env: { SHEET_SECRET: '' },
			db
		});
		expect(out).toMatchObject({ ok: false, status: 403 });
		expect(!out.ok && out.message).toContain('No rota Sheet is connected');
	});

	it('still reports success when the refresh afterwards fails', async () => {
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
		const out = await runEdit('slot', slotForm(), 'Sam', {
			env: SHEET,
			db,
			fetcher: sheet({ ok: true, version: 'v2' }).fetcher,
			refresh: async () => {
				throw new Error('pull failed');
			}
		});
		expect(out.ok).toBe(true);
		spy.mockRestore();
	});

	it('bad input never reaches the Sheet', async () => {
		const { sent, fetcher } = sheet({ ok: true, version: 'v2' });
		const out = await runEdit('slot', form({ id: 'x', slot: 'organ', value: '' }), 'Sam', {
			env: SHEET,
			db,
			fetcher
		});
		expect(out).toMatchObject({ ok: false, status: 400 });
		expect(sent).toEqual([]);
	});
});

describe('editActions (the route actions)', () => {
	const url = new URL('https://hub.example/admin/schedule');
	const locals = (role: App.Locals['role'], rota: string | null = 'Sam') =>
		({ user: role ? { id: 'u', email: 'e', name: rota } : null, rota, role }) as App.Locals;
	const request = () =>
		new Request(url, {
			method: 'POST',
			body: form({ id: '2026-11-29', slot: 'tradSound', value: 'Pat', expected: 'Jordan' })
		});

	it('a leader saves, and the `by` is their own rota name', async () => {
		const { sent, fetcher } = sheet({ ok: true, version: 'v2' });
		const actions = editActions(['slot'], () => ({ env: SHEET, db, fetcher }));
		const out = await actions.slot({ request: request(), locals: locals('coordinator'), url });
		expect(out).toMatchObject({ ok: true });
		expect(sent[0]).toMatchObject({ by: 'Sam' });
	});

	it('a refusal comes back as a form failure with the current value', async () => {
		const { fetcher } = sheet({ ok: false, reason: 'stale', current: 'Morgan' });
		const actions = editActions(['slot'], () => ({ env: SHEET, db, fetcher }));
		const out = (await actions.slot({ request: request(), locals: locals('admin'), url })) as {
			status: number;
			data: Record<string, unknown>;
		};
		expect(out.status).toBe(409);
		expect(out.data).toMatchObject({ ok: false, current: 'Morgan', value: 'Pat' });
		expect(out.data).not.toHaveProperty('status');
	});

	it('volunteers and signed-out visitors never reach the Sheet', async () => {
		const { sent, fetcher } = sheet({ ok: true, version: 'v2' });
		const actions = editActions(['slot'], () => ({ env: SHEET, db, fetcher }));
		await expect(
			actions.slot({ request: request(), locals: locals('volunteer'), url })
		).rejects.toMatchObject({ status: 403 });
		await expect(
			actions.slot({ request: request(), locals: locals(null, null), url })
		).rejects.toMatchObject({ status: 303 });
		expect(sent).toEqual([]);
	});
});

describe('CellEdits (page state)', () => {
	const k = 'slot:2026-11-29:tradSound';

	it('a live update does not wipe a cell being edited', () => {
		const e = new CellEdits();
		expect(e.value(k, 'Jordan')).toBe('Jordan');
		e.focus(k, 'Jordan');
		// Someone else's change arrives while the dropdown is open.
		expect(e.value(k, 'Morgan')).toBe('Jordan');
		expect(e.expected(k, 'Morgan')).toBe('Jordan');
		e.choose(k, 'Pat');
		expect(e.value(k, 'Morgan')).toBe('Pat');
		e.blur(k);
		expect(e.value(k, 'Morgan')).toBe('Pat');
	});

	it('a cell not being edited follows the live value', () => {
		const e = new CellEdits();
		e.focus(k, 'Jordan');
		e.blur(k);
		expect(e.value(k, 'Morgan')).toBe('Morgan');
	});

	it('a refusal keeps the choice, shows the message, and the next try expects the new value', () => {
		const e = new CellEdits();
		e.focus(k, 'Jordan');
		e.choose(k, 'Pat');
		e.pending[k] = true;
		const saved = e.settle(k, {
			type: 'failure',
			data: { message: 'Someone changed this', current: 'Morgan' }
		});
		expect(saved).toBe(false);
		expect(e.pending[k]).toBeUndefined();
		expect(e.value(k, 'Morgan')).toBe('Pat');
		expect(e.problems[k]).toEqual({ message: 'Someone changed this', current: 'Morgan' });
		expect(e.expected(k, 'Morgan')).toBe('Morgan');
		e.useTheirs(k);
		expect(e.value(k, 'Morgan')).toBe('Morgan');
		expect(e.problems[k]).toBeUndefined();
	});

	it('a success clears the edit and marks the cell saved', () => {
		const e = new CellEdits();
		e.focus(k, 'Jordan');
		e.choose(k, 'Pat');
		expect(e.settle(k, { type: 'success', data: { ok: true } })).toBe(true);
		expect(e.editing(k)).toBe(false);
		expect(e.saved[k]).toBe(true);
		expect(e.value(k, 'Pat')).toBe('Pat');
	});

	it('after a save the new value shows until the rota copy catches up, then the copy wins', () => {
		const e = new CellEdits();
		e.focus(k, 'Jordan');
		e.choose(k, 'Pat');
		e.settle(k, { type: 'success', data: { ok: true, value: 'Pat' } });
		// The reload right after the save still has the old copy.
		expect(e.value(k, 'Jordan')).toBe('Pat');
		// Focusing again starts from what is on screen, so `expected` matches the Sheet.
		e.focus(k, 'Jordan');
		expect(e.expected(k, 'Jordan')).toBe('Pat');
		e.blur(k);
		// The copy catches up, or someone changes it again: show the copy.
		expect(e.value(k, 'Pat')).toBe('Pat');
		expect(e.value(k, 'Morgan')).toBe('Morgan');
		// Never forever: after two minutes the copy wins even if it never moved.
		expect(e.value(k, 'Jordan', Date.now() + 121_000)).toBe('Jordan');
	});

	it('counts unsaved picks, not picks put back to what was there', () => {
		const e = new CellEdits();
		const k2 = 'slot:2026-11-29:contPro';
		e.focus(k, 'Jordan');
		e.choose(k, 'Pat');
		e.focus(k2, 'Sam');
		e.choose(k2, 'Sam');
		expect(e.unsaved).toBe(1);
		e.settle(k, { type: 'success', data: { ok: true } });
		expect(e.unsaved).toBe(0);
	});

	it('an error without a message still says something useful', () => {
		const e = new CellEdits();
		e.settle(k, { type: 'error' });
		expect(e.problems[k].message).toContain('Could not save');
	});
});

describe('labels', () => {
	it('names the current admin page and reads dates and Schedule values', () => {
		expect(currentAdminPage('/admin').label).toBe('Overview');
		expect(currentAdminPage('/admin/schedule/').label).toBe('Schedule');
		expect(currentAdminPage('/admin/logs').label).toBe('Logs');
		expect(fmtDay('2026-11-29')).toBe('Sun, Nov 29');
		// Two special services on one date are told apart by the time in the note.
		const eve = [
			{ id: '2026-12-24', date: '2026-12-24', note: 'Christmas Eve, one service at 5:00 pm' },
			{ id: '2026-12-24#2', date: '2026-12-24', note: 'Late service at 11:00 PM' },
			{ id: '2026-12-27', date: '2026-12-27', note: '' }
		];
		expect(eve.map((r) => rowLabel(r, eve))).toEqual([
			'Thu, Dec 24, 5:00 pm',
			'Thu, Dec 24, 11:00 pm',
			'Sun, Dec 27'
		]);
		expect(rowLabel({ ...eve[1], note: '' }, eve)).toBe('Thu, Dec 24, service 2');
		expect(shown('')).toBe('Needed');
		expect(shown('—')).toBe('Not needed');
		expect(shown('Pat')).toBe('Pat');
	});

	it('splits a date for the date block and says how long ago someone was here', () => {
		expect(dateParts('2026-11-29')).toEqual({ weekday: 'Sun', month: 'Nov', day: '29' });
		expect(dateParts('soon')).toEqual({ weekday: '', month: '', day: 'soon' });
		const now = Date.parse('2026-11-21T15:00:00Z');
		expect(fmtAgo('2026-11-21T14:59:30Z', now)).toBe('Just now');
		expect(fmtAgo('2026-11-21T14:40:00Z', now)).toBe('20 minutes ago');
		expect(fmtAgo('2026-11-21T14:00:00Z', now)).toBe('An hour ago');
		expect(fmtAgo('2026-11-21T09:00:00Z', now)).toBe('6 hours ago');
		expect(fmtAgo('2026-11-20T09:00:00Z', now)).toBe('Yesterday');
		expect(fmtAgo('2026-11-10T14:00:00Z', now)).toBe('Nov 10, 9:00 AM');
		expect(fmtAgo('', now)).toBe('');
	});
});
