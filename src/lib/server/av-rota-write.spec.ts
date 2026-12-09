// The AV rota in the hub, step A2 (docs/REFERENCE.md "AV rota in the hub"): the one edit path
// (`hubAvAction`), the overlay and the routing in `callAction`. Placeholder names only; never a
// real Sheet.
import { describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { callAction } from './sheet';
import { syncFromSheet } from './sync';
import { hubAvAction, importAv, isAvAction, overlayAv, readAv } from './av-rota';

const NOW = new Date('2026-12-08T15:00:00Z');
const TODAY = '2026-12-08';
const snap = () => structuredClone(fixture) as Snapshot;
type Db = ReturnType<typeof memoryD1>;

async function ready(s = snap()) {
	const db = memoryD1();
	await importAv(db, s, new Date('2026-12-01T00:00:00Z'));
	return db;
}
const run = (db: Db, a: Action) => hubAvAction(db, a, NOW);
const cell = (db: Db, id: string, col: string) =>
	(
		db.raw.prepare(`SELECT ${col} AS v FROM av_sundays WHERE service_id = ?`).get(id) as {
			v: string;
		}
	).v;
const person = (db: Db, rota: string) =>
	db.raw.prepare(`SELECT * FROM av_people WHERE rota = ?`).get(rota) as Record<string, string>;
const hubHistory = (db: Db) =>
	(
		db.raw
			.prepare(
				`SELECT who, area, row_key, field, old_value, new_value FROM av_history
				 WHERE source = 'hub' ORDER BY id`
			)
			.all() as Record<string, string | null>[]
	).map((r) => ({ ...r }));

describe('hubAvAction: each write, switch on', () => {
	it('setSlot writes one cell with a history row, and refuses a stale expected', async () => {
		const db = await ready();
		expect(
			await run(db, {
				action: 'setSlot',
				by: 'Sam',
				id: '2026-12-20',
				slot: 'contPro',
				value: 'Morgan',
				expected: ''
			})
		).toEqual({ ok: true, version: 'hub' });
		expect(cell(db, '2026-12-20', 'cont_pro')).toBe('Morgan');
		expect(hubHistory(db)).toEqual([
			{
				who: 'Sam',
				area: 'sundays',
				row_key: '2026-12-20',
				field: 'cont_pro',
				old_value: '',
				new_value: 'Morgan'
			}
		]);
		// Someone else's write got in first: the old expected is refused with what is there now.
		expect(
			await run(db, {
				action: 'setSlot',
				by: 'Sam',
				id: '2026-12-20',
				slot: 'contPro',
				value: 'Robin',
				expected: ''
			})
		).toEqual({ ok: false, reason: 'stale', current: 'Morgan' });
		expect(cell(db, '2026-12-20', 'cont_pro')).toBe('Morgan');
		expect(hubHistory(db)).toHaveLength(1);
	});

	it('setSlot refuses a name off the pick list and an unknown Sunday', async () => {
		const db = await ready();
		// Pat is Not trained on ProPresenter; Drew is Paused.
		for (const value of ['Pat', 'Drew', 'Nobody'])
			expect(
				await run(db, { action: 'setSlot', by: 'Sam', id: '2026-12-20', slot: 'contPro', value })
			).toMatchObject({ ok: false, reason: 'invalid' });
		expect(
			await run(db, { action: 'setSlot', by: 'Sam', id: '2099-01-01', slot: 'contPro', value: '' })
		).toMatchObject({ ok: false, reason: 'not_found' });
		expect(hubHistory(db)).toEqual([]);
	});

	it('the version guard: a write against an old version changes nothing', async () => {
		const db = await ready();
		// Bump the row underneath, as a racing write would, after the hub read it.
		const raw = db.raw;
		const prepare = db.prepare.bind(db);
		let bumped = false;
		vi.spyOn(db, 'prepare').mockImplementation((sql: string) => {
			if (!bumped && sql.startsWith('UPDATE av_sundays')) {
				bumped = true;
				raw.exec(
					`UPDATE av_sundays SET cont_pro = 'Riley', version = version + 1 WHERE service_id = '2026-12-20'`
				);
			}
			return prepare(sql);
		});
		expect(
			await run(db, {
				action: 'setSlot',
				by: 'Sam',
				id: '2026-12-20',
				slot: 'contPro',
				value: 'Morgan',
				expected: ''
			})
		).toEqual({ ok: false, reason: 'stale', current: 'Riley' });
		expect(cell(db, '2026-12-20', 'cont_pro')).toBe('Riley');
		expect(hubHistory(db)).toEqual([]);
	});

	it('setNote, setStandby and setLearning', async () => {
		const db = await ready();
		const id = '2026-12-13';
		expect(
			await run(db, { action: 'setNote', by: 'Sam', id, value: 'Carols', expected: '' })
		).toMatchObject({ ok: true });
		expect(
			await run(db, { action: 'setStandby', by: 'Sam', id, value: 'Pat', expected: '' })
		).toMatchObject({ ok: true });
		expect(
			await run(db, { action: 'setLearning', by: 'Sam', id, value: 'Jamie', expected: 'Riley' })
		).toEqual({ ok: false, reason: 'stale', current: '' });
		expect([cell(db, id, 'note'), cell(db, id, 'standby'), cell(db, id, 'learning')]).toEqual([
			'Carols',
			'Pat',
			''
		]);
		expect(hubHistory(db).map((h) => h.field)).toEqual(['note', 'standby']);
	});

	it('setAway adds and removes one name', async () => {
		const db = await ready();
		const id = '2026-12-20';
		expect(cell(db, id, 'away')).toBe('Jordan');
		await run(db, { action: 'setAway', by: 'Lee', id, person: 'Lee', away: true });
		expect(cell(db, id, 'away')).toBe('Jordan, Lee');
		await run(db, { action: 'setAway', by: 'Sam', id, person: 'Jordan', away: false });
		expect(cell(db, id, 'away')).toBe('Lee');
		expect(
			await run(db, { action: 'setAway', by: 'Sam', id, person: 'Nobody', away: true })
		).toMatchObject({ ok: false, reason: 'not_found' });
	});

	it("cantMakeIt clears the person's jobs and adds them to Away, only for the jobs they hold", async () => {
		const db = await ready();
		const id = '2026-12-20';
		expect(await run(db, { action: 'cantMakeIt', by: 'Robin', id, expected: 'tradPro' })).toEqual({
			ok: false,
			reason: 'stale',
			current: 'tradSound'
		});
		expect(
			await run(db, { action: 'cantMakeIt', by: 'Robin', id, expected: 'tradSound,photo' })
		).toMatchObject({ ok: true });
		expect(cell(db, id, 'trad_sound')).toBe('');
		expect(cell(db, id, 'away')).toBe('Jordan, Robin');
	});

	it('setMyWishes changes only the fields sent', async () => {
		const db = await ready();
		expect(
			await run(db, {
				action: 'setMyWishes',
				by: 'Pat',
				maxPerMonth: '2',
				prefs: { with: 'Sam' }
			})
		).toMatchObject({ ok: true });
		const p = person(db, 'Pat');
		expect([p.max_per_month, p.pref_with]).toEqual(['2', 'Sam']);
		expect(await run(db, { action: 'setMyWishes', by: 'Pat', maxPerMonth: '9' })).toMatchObject({
			ok: false,
			reason: 'invalid'
		});
	});

	it('setTraining sets an AV mark with expected', async () => {
		const db = await ready();
		const a = {
			action: 'setTraining' as const,
			by: 'Sam',
			name: 'Pat Example',
			job: 'pro' as const,
			value: 'Training'
		};
		expect(await run(db, { ...a, expected: 'Trained' })).toEqual({
			ok: false,
			reason: 'stale',
			current: 'Not trained'
		});
		expect(await run(db, { ...a, expected: 'Not trained' })).toMatchObject({ ok: true });
		expect(await run(db, { ...a, name: 'Nobody Example', expected: 'Not trained' })).toMatchObject({
			ok: false,
			reason: 'not_found'
		});
		// Photo and Video are creative-rota.ts's, not this file's.
		expect(isAvAction({ ...a, job: 'photo' })).toBe(false);
	});

	it('setRosterField: status, until, email (never kept in history), and refuses a taken email', async () => {
		const db = await ready();
		const base = { action: 'setRosterField' as const, by: 'Sam', name: 'Drew' };
		expect(
			await run(db, { ...base, field: 'status', value: 'On rota', expected: 'Paused' })
		).toMatchObject({ ok: true });
		expect(
			await run(db, { ...base, field: 'until', value: '', expected: '2027-01-31' })
		).toMatchObject({ ok: true });
		expect(await run(db, { ...base, field: 'email', value: 'drew@example.org' })).toMatchObject({
			ok: true
		});
		const takenBy = person(db, 'Sam').email;
		expect(await run(db, { ...base, field: 'email', value: takenBy })).toMatchObject({
			ok: false,
			reason: 'invalid'
		});
		expect(isAvAction({ ...base, field: 'creativeRota', value: 'Yes' })).toBe(false);
		const emailRow = hubHistory(db).find((h) => h.field === 'email')!;
		expect([emailRow.old_value, emailRow.new_value]).toEqual([null, null]);
	});

	it('addRosterPerson picks a free rota name and adds a Training row when On rota', async () => {
		const db = await ready();
		expect(
			await run(db, {
				action: 'addRosterPerson',
				by: 'Sam',
				name: 'Sam Newperson',
				email: 'sam.new@example.org',
				status: 'On rota'
			})
		).toEqual({ ok: true, version: 'hub', rota: 'Sam N' });
		expect(person(db, 'Sam N').full).toBe('Sam Newperson');
		const marks = db.raw
			.prepare(`SELECT job, value FROM av_training WHERE name = 'Sam Newperson' ORDER BY job`)
			.all();
		expect(marks).toHaveLength(4);
		expect(
			await run(db, {
				action: 'addRosterPerson',
				by: 'Sam',
				name: 'Sam Newperson',
				email: 'x@example.org'
			})
		).toMatchObject({ ok: false, reason: 'invalid' });
	});

	it('setSetupValue and addSpecialService', async () => {
		const db = await ready();
		expect(
			await run(db, {
				action: 'setSetupValue',
				by: 'Sam',
				key: 'service1After',
				value: '10:00',
				expected: '9:30'
			})
		).toEqual({ ok: false, reason: 'stale', current: '11:00' });
		expect(
			await run(db, {
				action: 'setSetupValue',
				by: 'Sam',
				key: 'service1After',
				value: '10:00',
				expected: '11:00'
			})
		).toMatchObject({ ok: true });
		expect(
			await run(db, {
				action: 'setSetupValue',
				by: 'Sam',
				key: 'service1Name',
				value: 'Contemporary'
			})
		).toMatchObject({ ok: false, reason: 'invalid' });

		const special = {
			action: 'addSpecialService' as const,
			by: 'Sam',
			date: '2026-12-31',
			name: 'Watchnight',
			times: '7 pm, 11 pm',
			service: 0 as const
		};
		expect(await run(db, special)).toMatchObject({ ok: true });
		expect(await run(db, special)).toMatchObject({ ok: true }); // the same again adds nothing
		const rows = db.raw
			.prepare(
				`SELECT service_id, note, special, trad_sound, cont_sound FROM av_sundays WHERE date = '2026-12-31'`
			)
			.all()
			.map((r) => ({ ...r }));
		expect(rows).toEqual([
			{
				service_id: '2026-12-31',
				note: 'Watchnight, 7 pm',
				special: 1,
				trad_sound: '',
				cont_sound: '—'
			},
			{
				service_id: '2026-12-31#2',
				note: 'Watchnight, 11 pm',
				special: 1,
				trad_sound: '',
				cont_sound: '—'
			}
		]);
	});

	it('applyDraft copies the draft into blank cells only, skipping Away and the same row', async () => {
		const s = snap();
		s.services.push({
			id: '2027-01-24',
			date: '2027-01-24',
			special: false,
			note: '',
			slots: {
				tradStream: 'Riley',
				tradSound: '',
				tradPro: '',
				tradCamera: '',
				contSound: '',
				contPro: ''
			},
			away: ['Jordan'],
			standby: '',
			learning: ''
		});
		const db = await ready(s);
		// The hub's draft (av_draft), never the Sheet's tab in the mirror.
		db.raw.exec(`DELETE FROM draft`);
		db.raw.exec(
			`INSERT INTO av_draft_meta (id, until, open, imported_at) VALUES (1, NULL, '[]', 'x')`
		);
		const ins = db.raw.prepare(
			`INSERT INTO av_draft (row_id, sort, date, note, trad_stream, trad_sound, trad_pro, trad_camera, cont_sound, cont_pro, changed_at, changed_by)
			 VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, 'x', 'import')`
		);
		ins.run('2027-01-24', 0, '2027-01-24', 'Sam', 'Jordan', 'Lee', '—', 'Alex', 'Riley');
		expect(await run(db, { action: 'applyDraft', by: 'Sam' })).toMatchObject({ ok: true });
		const row = db.raw
			.prepare(
				`SELECT trad_stream, trad_sound, trad_pro, trad_camera, cont_sound, cont_pro FROM av_sundays WHERE service_id = '2027-01-24'`
			)
			.get();
		// Riley stays (not blank); Jordan is away; Riley is already on the row for cont_pro.
		expect({ ...row }).toEqual({
			trad_stream: 'Riley',
			trad_sound: '',
			trad_pro: 'Lee',
			trad_camera: '—',
			cont_sound: 'Alex',
			cont_pro: ''
		});
	});

	it('a failure is an "error" answer, never a throw', async () => {
		const db = await ready();
		db.raw.exec('DROP TABLE av_history');
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(
			await run(db, { action: 'setNote', by: 'Sam', id: '2026-12-13', value: 'x' })
		).toMatchObject({ ok: false, reason: 'error' });
		spy.mockRestore();
	});

	it('checkIn saves the wishes and marks every away date; never a phone', async () => {
		const db = await ready();
		expect(
			await run(db, {
				action: 'checkIn',
				by: 'Sam',
				services: 'Both',
				often: 2,
				contact: 'Email',
				away: ['2026-12-20'],
				phone: '555 0100',
				note: 'Placeholder note'
			})
		).toMatchObject({ ok: true });
		expect(person(db, 'Sam')).toMatchObject({
			services: 'Both',
			max_per_month: '2',
			best: 'Email'
		});
		expect(cell(db, '2026-12-20', 'away')).toContain('Sam');
		expect(JSON.stringify(hubHistory(db))).not.toContain('555');
	});

	it('trainingUpdate sets the four marks; reportProblem keeps an anonymous report', async () => {
		const db = await ready();
		const jobs = { camera: 'Training', sound: 'Trained', pro: 'Not trained', stream: 'Training' };
		expect(await run(db, { action: 'trainingUpdate', by: 'Sam', jobs })).toMatchObject({
			ok: true
		});
		const marks = db.raw
			.prepare(`SELECT job, value FROM av_training WHERE name = 'Sam Example' ORDER BY job`)
			.all()
			.map((r) => ({ ...(r as object) }));
		expect(marks).toContainEqual({ job: 'sound', value: 'Trained' });
		expect(marks).toContainEqual({ job: 'pro', value: 'Not trained' });
		expect(
			await run(db, {
				action: 'reportProblem',
				by: 'Sam',
				service: 'Both services',
				what: 'Placeholder problem',
				stream: 'No',
				anonymous: true,
				other: true
			})
		).toMatchObject({ ok: true });
		expect(hubHistory(db).at(-1)).toMatchObject({ who: 'anonymous', field: 'problem' });
	});

	it('fillDraft is refused: the Sheet would plan from frozen tabs', async () => {
		expect(await run(await ready(), { action: 'fillDraft', by: 'Sam' })).toMatchObject({
			ok: false,
			reason: 'invalid'
		});
	});

	it('leaves mail to the Sheet, and answers the Draft Rota cells itself', () => {
		expect(
			isAvAction({ action: 'notifyEnquiry', by: 'app', name: 'Sam', contact: 'x', job: 'Sound' })
		).toBe(false);
		expect(
			isAvAction({ action: 'setDraftCell', by: 'Sam', id: 'x', slot: 'tradSound', value: '' })
		).toBe(true);
	});
});

describe('overlayAv', () => {
	it('gives back the snapshot unchanged when the tables match it', async () => {
		const db = await ready();
		const out = overlayAv(snap(), await readAv(db), TODAY);
		expect(out).toEqual(snap());
	});

	it('lays hub writes over the snapshot, keeping Roster order and colours', async () => {
		const db = await ready();
		await run(db, {
			action: 'setSlot',
			by: 'Sam',
			id: '2026-12-20',
			slot: 'contPro',
			value: 'Morgan'
		});
		await run(db, {
			action: 'addRosterPerson',
			by: 'Sam',
			name: 'Quinn Example',
			email: 'quinn@example.org',
			status: 'On rota'
		});
		await run(db, {
			action: 'addSpecialService',
			by: 'Sam',
			date: '2026-12-24',
			name: 'Carols',
			times: '3 pm'
		});
		const before = snap();
		const out = overlayAv(snap(), await readAv(db), TODAY);
		expect(out.services.find((s) => s.id === '2026-12-20')!.slots.contPro).toBe('Morgan');
		expect(out.people.slice(0, before.people.length).map((p) => [p.rota, p.colour])).toEqual(
			before.people.map((p) => [p.rota, p.colour])
		);
		expect(out.people.at(-1)).toMatchObject({ rota: 'Quinn', full: 'Quinn Example', colour: '' });
		expect(out.training.find((t) => t.name === 'Quinn Example')).toMatchObject({
			sound: 'Not trained'
		});
		// The new Christmas Eve row sits after the Sheet's two, before the next date.
		const eve = out.services.map((s) => s.id).filter((id) => id.startsWith('2026-12-2'));
		expect(eve).toEqual(['2026-12-20', '2026-12-24', '2026-12-24#2', '2026-12-24#3', '2026-12-27']);
		// Pick lists come from the hub's rule once the Roster moved: Pat is Not trained on pro.
		expect(out.choices.slots.contPro).not.toContain('Pat');
		expect(out.choices.slots.contPro).toContain('Morgan');
	});
});

describe('callAction routing', () => {
	const sheetEnv = (db: Db, on: boolean) => ({
		DB: db,
		SHEET_SECRET: 's'.repeat(64),
		SHEET_URL: 'https://script.example/exec',
		...(on ? { AV_IN_HUB: 'on' } : {})
	});
	const sheetSaysOk = () =>
		vi.fn(
			async () => new Response(JSON.stringify({ ok: true, version: 'v' }))
		) as unknown as typeof fetch;

	it('off: every AV write goes to the Sheet exactly as before', async () => {
		const db = await ready();
		const fetcher = sheetSaysOk();
		const a: Action = {
			action: 'setSlot',
			by: 'Sam',
			id: '2026-12-20',
			slot: 'contPro',
			value: 'Morgan'
		};
		expect(await callAction(sheetEnv(db, false), a, fetcher)).toEqual({ ok: true, version: 'v' });
		expect(fetcher).toHaveBeenCalledTimes(1);
		expect(cell(db, '2026-12-20', 'cont_pro')).toBe('');
	});

	it('on: AV writes stay in the hub; cantMakeIt frees the Creative job too', async () => {
		const db = await ready();
		const fetcher = sheetSaysOk();
		const env = { ...sheetEnv(db, true), CREATIVE_IN_HUB: 'on' };
		db.raw.exec(
			`INSERT INTO creative_slots (service_id, date, slot, person, updated_at, updated_by)
			 VALUES ('2026-12-13', '2026-12-13', 'photo', 'Morgan', 'x', 'x')`
		);
		db.raw.exec(
			`INSERT INTO services (id, date, special, note, sort) VALUES ('2026-12-13', '2026-12-13', 0, '', 0)`
		);
		expect(
			await callAction(
				env,
				{ action: 'setSlot', by: 'Sam', id: '2026-12-20', slot: 'contPro', value: 'Morgan' },
				fetcher
			)
		).toEqual({ ok: true, version: 'hub' });
		db.raw.exec(`UPDATE av_sundays SET trad_camera = 'Morgan' WHERE service_id = '2026-12-13'`);
		expect(
			await callAction(
				env,
				{ action: 'cantMakeIt', by: 'Morgan', id: '2026-12-13', expected: 'tradCamera,photo' },
				fetcher
			)
		).toEqual({ ok: true, version: 'hub' });
		expect(cell(db, '2026-12-13', 'trad_camera')).toBe('');
		expect(cell(db, '2026-12-13', 'away')).toBe('Morgan');
		const photo = db.raw
			.prepare(`SELECT person FROM creative_slots WHERE service_id = '2026-12-13'`)
			.get() as { person: string };
		expect(photo.person).toBe('');
		// Nothing above reached the Sheet (av-draft.spec.ts covers the Draft Rota cells).
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('on: the pull writes the hub tables into the mirror', async () => {
		const db = memoryD1();
		const fetcher = vi.fn(
			async () =>
				new Response(JSON.stringify(snap()), { headers: { 'content-type': 'application/json' } })
		) as unknown as typeof fetch;
		await syncFromSheet(sheetEnv(db, false), { fetcher });
		const on = sheetEnv(db, true);
		await callAction(on, {
			action: 'setSlot',
			by: 'Sam',
			id: '2026-12-20',
			slot: 'contPro',
			value: 'Morgan',
			expected: ''
		});
		await syncFromSheet(on, { fetcher });
		const row = db.raw.prepare(`SELECT cont_pro FROM services WHERE id = '2026-12-20'`).get() as {
			cont_pro: string;
		};
		expect(row.cont_pro).toBe('Morgan');
	});
});
