// In-app forms: the flag, the date lists, payloads and validation, and the four result states,
// over the real migrations (node:sqlite) and the fixture rota (placeholder names).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Action } from '#lib/rota-types.js';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listPeople, listTraining, servicesInRange } from './db';
import { seedRota } from './rota-seed.testutil';
import {
	CHECK_IN_LAST_DAY,
	checkInDates,
	checkInDefaults,
	checkInPayload,
	formResult,
	formsInApp,
	problemDays,
	problemPayload,
	problemServices,
	sendForm,
	trainingDefaults,
	trainingPayload,
	type CheckInContext
} from './forms';

const TODAY = '2026-11-21'; // a Saturday

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

describe('formsInApp', () => {
	it('is on only for exactly "on"', () => {
		expect(formsInApp({ FORMS_IN_APP: 'on' })).toBe(true);
		for (const v of [undefined, '', 'On', 'ON', 'yes', 'true', '1', ' on', 'on ']) {
			expect(formsInApp({ FORMS_IN_APP: v })).toBe(false);
		}
		expect(formsInApp({})).toBe(false);
	});
});

describe('checkInDates', () => {
	it('lists every Sunday from today and stops at the last day', () => {
		const d = checkInDates([], TODAY).map((x) => x.date);
		expect(d[0]).toBe('2026-11-22');
		expect(d.every((x) => new Date(`${x}T00:00:00Z`).getUTCDay() === 0)).toBe(true);
		expect(d.at(-1)).toBe('2027-03-28');
		expect(d).not.toContain('2027-04-04');
		expect(CHECK_IN_LAST_DAY).toBe('2027-03-31');
	});
	it('includes today when it is a Sunday', () => {
		expect(checkInDates([], '2026-11-22')[0].date).toBe('2026-11-22');
	});
	it('adds a special service on another weekday, once, in date order', () => {
		const rows = [
			{ date: '2026-12-24', special: true, note: 'Christmas Eve' },
			{ date: '2026-12-24', special: true, note: 'Christmas Eve late' },
			{ date: '2026-12-27', special: true, note: 'Special on a Sunday' },
			{ date: '2027-04-02', special: true, note: 'Too late' },
			{ date: '2026-11-19', special: true, note: 'Past' }
		];
		const d = checkInDates(rows, TODAY);
		const eve = d.filter((x) => x.date === '2026-12-24');
		expect(eve).toHaveLength(1);
		expect(eve[0].label).toContain('Christmas Eve');
		expect(d.filter((x) => x.date === '2026-12-27')).toHaveLength(1);
		expect(d.map((x) => x.date)).not.toContain('2027-04-02');
		expect(d.map((x) => x.date)).not.toContain('2026-11-19');
		const dates = d.map((x) => x.date);
		expect(dates).toEqual([...dates].sort());
	});
	it('picks up the fixture special rows from D1, one choice for the day', async () => {
		const rows = await servicesInRange(db, TODAY, CHECK_IN_LAST_DAY);
		const eve = checkInDates(rows, TODAY).filter((x) => x.date === '2026-12-24');
		expect(eve).toHaveLength(1);
		expect(eve[0].label).toContain('Christmas Eve');
	});
});

const ctx = (): CheckInContext => ({
	servicesChoices: (fixture as unknown as Snapshot).choices.services,
	contactChoices: (fixture as unknown as Snapshot).choices.contact,
	dates: checkInDates([], TODAY)
});
const goodCheckIn = {
	services: 'Both',
	often: '2',
	contact: 'Email',
	away: ['2026-11-29'],
	later: '',
	phone: '',
	note: ''
};

describe('checkInPayload', () => {
	it('builds the action with by from the caller and often as a number', () => {
		const r = checkInPayload('Sam', goodCheckIn, ctx());
		expect(r).toEqual({
			ok: true,
			action: {
				action: 'checkIn',
				by: 'Sam',
				services: 'Both',
				often: 2,
				contact: 'Email',
				away: ['2026-11-29']
			}
		});
		if (r.ok) {
			expect(r.action).not.toHaveProperty('name');
			expect(r.action).not.toHaveProperty('silent');
		}
	});
	it('rejects values the form would not offer', () => {
		const bad = (over: Partial<typeof goodCheckIn>) =>
			checkInPayload('Sam', { ...goodCheckIn, ...over }, ctx());
		expect(bad({ services: 'Nobody' }).ok).toBe(false);
		expect(bad({ services: '' }).ok).toBe(false);
		expect(bad({ often: '4' }).ok).toBe(false);
		expect(bad({ often: '' }).ok).toBe(false);
		expect(bad({ contact: 'Carrier pigeon' }).ok).toBe(false);
		expect(bad({ away: ['2026-11-23'] }).ok).toBe(false); // a Monday
		expect(bad({ away: ['2027-04-04'] }).ok).toBe(false); // past the last day
		expect(bad({ note: 'x'.repeat(1001) }).ok).toBe(false);
		expect(bad({ later: 'x'.repeat(1001) }).ok).toBe(false);
		expect(bad({ phone: 'call me maybe' }).ok).toBe(false);
		expect(bad({ phone: '1'.repeat(41) }).ok).toBe(false);
	});
	it('keeps optional text and a phone number, drops blanks and repeated dates', () => {
		const r = checkInPayload(
			'Sam',
			{ ...goodCheckIn, away: ['2026-11-29', '2026-11-29'], phone: '(555) 010-0000', note: ' hi ' },
			ctx()
		);
		expect(r.ok && r.action).toMatchObject({
			away: ['2026-11-29'],
			phone: '(555) 010-0000',
			note: 'hi'
		});
	});
	it('starts from the Roster values when they are valid', async () => {
		const people = await listPeople(db);
		const sam = people.find((p) => p.rota === 'Sam');
		expect(checkInDefaults(sam, ctx())).toEqual({ services: 'Both', often: '2', contact: 'Email' });
		expect(checkInDefaults(undefined, ctx())).toEqual({ services: '', often: '', contact: '' });
		// "4 a month" is not on the check-in's list, so it starts blank.
		expect(checkInDefaults({ ...sam!, maxPerMonth: '4' }, ctx()).often).toBe('');
	});
});

describe('trainingPayload', () => {
	const jobs = { camera: 'Trained', sound: 'Training', pro: 'Not trained', stream: 'Trained' };
	it('builds the action with all four jobs', () => {
		const r = trainingPayload('Sam', { jobs, note: '' });
		expect(r).toEqual({ ok: true, action: { action: 'trainingUpdate', by: 'Sam', jobs } });
	});
	it('needs all four, each an allowed value, and a short note', () => {
		expect(trainingPayload('Sam', { jobs: { ...jobs, pro: '' }, note: '' }).ok).toBe(false);
		expect(trainingPayload('Sam', { jobs: { ...jobs, pro: 'Expert' }, note: '' }).ok).toBe(false);
		expect(trainingPayload('Sam', { jobs, note: 'x'.repeat(1001) }).ok).toBe(false);
		const r = trainingPayload('Sam', { jobs, note: ' keen ' });
		expect(r.ok && r.action.note).toBe('keen');
	});
	it('starts from the Training tab, matched by full name', async () => {
		const [people, rows] = await Promise.all([listPeople(db), listTraining(db)]);
		const sam = people.find((p) => p.rota === 'Sam');
		expect(trainingDefaults(sam, rows).jobs).toEqual({
			camera: 'Not trained',
			sound: 'Trained',
			pro: 'Training',
			stream: 'Trained'
		});
		expect(trainingDefaults(undefined, rows).jobs.camera).toBe('');
	});
});

describe('problem form', () => {
	const rows = [
		{ id: '2026-10-11', date: '2026-10-11', special: false, note: '' }, // 41 days back: out
		{ id: '2026-10-18', date: '2026-10-18', special: false, note: '' }, // 34 days back: in
		{ id: '2026-11-22', date: '2026-11-22', special: false, note: '' },
		{ id: '2026-11-27', date: '2026-11-27', special: true, note: 'Thanksgiving' }, // 6 days ahead: in
		{ id: '2026-11-29', date: '2026-11-29', special: false, note: '' } // 8 days ahead: out
	];
	const days = problemDays(rows, TODAY);
	const services = problemServices((fixture as unknown as Snapshot).setup);
	const good = {
		day: '2026-11-22',
		service: 'Traditional service',
		what: 'The slides froze.',
		stream: 'No',
		anonymous: false
	};

	it('offers rows from 5 weeks back to 6 days ahead', () => {
		expect(days.map((d) => d.id)).toEqual(['2026-10-18', '2026-11-22', '2026-11-27']);
		expect(days[2].label).toContain('Thanksgiving');
	});
	it('takes the first two services from Setup, the earlier one first', () => {
		expect(services).toEqual([
			'Contemporary service',
			'Traditional service',
			'Both services',
			'A special service',
			'Not sure'
		]);
		expect(problemServices(null)[0]).toBe('Contemporary service');
		expect(problemServices(null, ['Late carol service'])).toContain('Late carol service');
	});
	it('builds an id payload, or other: true for another day; anonymous only when ticked', () => {
		const a = problemPayload('Sam', good, { days, services });
		expect(a).toEqual({
			ok: true,
			action: {
				action: 'reportProblem',
				by: 'Sam',
				service: 'Traditional service',
				what: 'The slides froze.',
				stream: 'No',
				id: '2026-11-22'
			}
		});
		const b = problemPayload('Sam', { ...good, day: 'other', anonymous: true }, { days, services });
		expect(b.ok && b.action).toMatchObject({ other: true, anonymous: true });
		expect(b.ok && b.action).not.toHaveProperty('id');
	});
	it('rejects an unlisted day, service or stream answer, and empty or long text', () => {
		const bad = (over: Partial<typeof good>) =>
			problemPayload('Sam', { ...good, ...over }, { days, services });
		expect(bad({ day: '' }).ok).toBe(false);
		expect(bad({ day: '2026-10-11' }).ok).toBe(false);
		expect(bad({ service: 'Third service' }).ok).toBe(false);
		expect(bad({ stream: 'Maybe' }).ok).toBe(false);
		expect(bad({ what: '   ' }).ok).toBe(false);
		expect(bad({ what: 'x'.repeat(2001) }).ok).toBe(false);
		expect(bad({ what: 'x'.repeat(2000) }).ok).toBe(true);
	});
});

describe('formResult: the four states', () => {
	it('ok', () => expect(formResult({ ok: true, version: 'v1' })).toEqual({ state: 'ok' }));
	it('forbidden with "off" is off; other forbidden is a plain error', () => {
		expect(formResult({ ok: false, reason: 'forbidden', message: 'off' })).toEqual({
			state: 'off'
		});
		const other = formResult({ ok: false, reason: 'forbidden', message: 'not on the Roster' });
		expect(other.state).toBe('error');
	});
	it('invalid keeps the Sheet reason in plain words', () => {
		const r = formResult({ ok: false, reason: 'invalid', message: 'what is required' });
		expect(r).toMatchObject({ state: 'invalid' });
		expect(r.state === 'invalid' && r.message).toContain('what is required');
	});
	it('locked, unreachable and anything else', () => {
		expect(formResult({ ok: false, reason: 'locked' })).toEqual({ state: 'locked' });
		expect(formResult({ ok: false, reason: 'unreachable' }).state).toBe('error');
		expect(formResult({ ok: false, reason: 'error' }).state).toBe('error');
	});
});

describe('sendForm', () => {
	const sheet = () => ({ DB: db });
	const jobs = { camera: 'Trained', sound: 'Trained', pro: 'Trained', stream: 'Trained' };
	const payload = (by = 'Sam'): Action => {
		const r = trainingPayload(by, { jobs, note: '' });
		if (!r.ok) throw new Error('bad fixture');
		return r.action;
	};
	const marks = (full: string) =>
		Object.fromEntries(
			(
				db.raw
					.prepare(`SELECT job, value FROM av_training WHERE name = ? AND archived_at IS NULL`)
					.all(full) as { job: string; value: string }[]
			).map((r) => [r.job, r.value])
		);
	const auditRows = () =>
		db.raw
			.prepare(`SELECT who, action FROM audit WHERE action <> 'sync' ORDER BY rowid`)
			.all()
			.map((r) => ({ ...r }));

	it('saves the signed-in person own marks in the hub, audits it and asks for a pull', async () => {
		const refresh = vi.fn(async () => undefined);
		const patBefore = marks('Pat Example');
		const r = await sendForm({ db, sheet: sheet(), refresh }, 'Sam', {
			ok: true,
			action: payload()
		});
		expect(r).toEqual({ state: 'ok' });
		expect(marks('Sam Example')).toEqual(jobs);
		// Nobody else's marks moved.
		expect(marks('Pat Example')).toEqual(patBefore);
		expect(refresh).toHaveBeenCalledOnce();
		expect(auditRows()).toEqual([{ who: 'Sam', action: 'trainingUpdate' }]);
	});
	it('someone who is not on the rota is told plainly, and nothing is stored', async () => {
		const refresh = vi.fn(async () => undefined);
		const r = await sendForm({ db, sheet: sheet(), refresh }, 'Drew', {
			ok: true,
			action: payload('Drew')
		});
		expect(r.state).toBe('invalid');
		expect(refresh).not.toHaveBeenCalled();
		expect(marks('Drew Example')).toEqual({});
	});
	it('keeps a problem report as a history row, as "anonymous" only when ticked', async () => {
		const built = problemPayload(
			'Sam',
			{
				day: 'other',
				service: 'Both services',
				what: 'The slides froze.',
				stream: 'No',
				anonymous: true
			},
			{ days: [], services: problemServices(null) }
		);
		const r = await sendForm({ db, sheet: sheet() }, 'Sam', built);
		expect(r).toEqual({ state: 'ok' });
		const rows = db.raw
			.prepare(`SELECT who, field, new_value FROM av_history WHERE field = 'problem'`)
			.all()
			.map((x) => ({ ...x }));
		expect(rows).toEqual([
			{
				who: 'anonymous',
				field: 'problem',
				new_value: expect.stringContaining('The slides froze.')
			}
		]);
	});
	it('does not write when validation failed', async () => {
		const refresh = vi.fn(async () => undefined);
		const r = await sendForm({ db, sheet: sheet(), refresh }, 'Sam', {
			ok: false,
			message: 'Pick one.'
		});
		expect(r).toEqual({ state: 'invalid', message: 'Pick one.' });
		expect(refresh).not.toHaveBeenCalled();
		expect(auditRows()).toEqual([]);
	});
	it('without a database it is a plain error, never a crash', async () => {
		const r = await sendForm({ db, sheet: {} }, 'Sam', { ok: true, action: payload() });
		expect(r.state).toBe('error');
	});
});
