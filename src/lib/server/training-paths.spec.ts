// Learning paths over the real migrations (node:sqlite): the Training tab mapping, ticks,
// Sunday sign-offs through setTraining, and taking one back. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import type { Action, ActionResult, Training } from '#lib/rota-types.js';
import { STEP_KINDS, matrixAfterSignOff, pathProgress } from '#lib/training-paths.js';
import { publish, saveDraft } from './documents';
import {
	cleanSteps,
	defaultPath,
	docSteps,
	livePath,
	pathDoc,
	progressFor,
	signOff,
	signOffsWaiting,
	tickSelf,
	trainingProfiles,
	undoSignOff
} from './training-paths';

describe('trainingProfiles', () => {
	const row = (name: string): Training => ({
		name,
		camera: '',
		sound: '',
		pro: '',
		stream: '',
		note: ''
	});
	it('links Training rows to rota names by full name first, then rota name', () => {
		const training = [row('Sam Placeholder'), row('Pat'), row('Someone Unknown')];
		const people = [
			{ rota: 'Sam', full: 'Sam Placeholder' },
			{ rota: 'Pat', full: 'Pat Example' },
			{ rota: 'Jordan', full: 'Jordan Example' }
		];
		expect(trainingProfiles(training, people)).toEqual({ 'Sam Placeholder': 'Sam', Pat: 'Pat' });
	});
});

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const sam = { rota: 'Sam', full: 'Sam Example' };
const row = (over: Partial<Training> = {}): Training => ({
	name: 'Sam Example',
	camera: 'Not trained',
	sound: 'Not trained',
	pro: 'Not trained',
	stream: 'Not trained',
	note: '',
	...over
});

function sheet(result: ActionResult = { ok: true, version: 'v2' }) {
	const sent: Action[] = [];
	return {
		sent,
		callAction: async (a: Action) => {
			sent.push(a);
			return result;
		}
	};
}

describe('matrixAfterSignOff', () => {
	it('only ever writes Training or Trained, and never lowers', () => {
		const allowed = ['Trained', 'Training', 'Not trained', ''];
		for (const kind of STEP_KINDS)
			for (const cur of allowed) {
				const v = matrixAfterSignOff(cur, kind);
				expect([null, 'Trained', 'Training']).toContain(v);
				if (cur === 'Trained') expect(v).toBeNull();
			}
	});
	it('maps each step', () => {
		expect(matrixAfterSignOff('Not trained', 'guide')).toBeNull();
		expect(matrixAfterSignOff('Not trained', 'video')).toBeNull();
		expect(matrixAfterSignOff('Not trained', 'shadow')).toBe('Training');
		expect(matrixAfterSignOff('', 'beside')).toBe('Training');
		expect(matrixAfterSignOff('Training', 'beside')).toBeNull();
		expect(matrixAfterSignOff('Training', 'alone')).toBe('Trained');
		expect(matrixAfterSignOff('Not trained', 'alone')).toBe('Trained');
		expect(matrixAfterSignOff('Trained', 'shadow')).toBeNull();
	});
});

describe('cleanSteps', () => {
	it('keeps good steps and drops refs on Sunday steps', () => {
		const r = cleanSteps([
			{ id: 'a', kind: 'guide', title: ' Read it ', ref: 'sound/desk' },
			{ id: 'b', kind: 'shadow', title: 'Watch', ref: 'ignored' }
		]);
		expect(r).toEqual({
			ok: true,
			steps: [
				{ id: 'a', kind: 'guide', title: 'Read it', ref: 'sound/desk' },
				{ id: 'b', kind: 'shadow', title: 'Watch', ref: '' }
			]
		});
	});
	it('refuses bad shapes', () => {
		expect(cleanSteps([{ id: 'a', kind: 'dance', title: 'x' }])).toEqual({
			ok: false,
			problem: 'bad-step'
		});
		expect(cleanSteps([{ id: 'a', kind: 'video', title: 'x', ref: 'javascript:1' }])).toEqual({
			ok: false,
			problem: 'bad-ref'
		});
		expect(cleanSteps([{ id: 'a', kind: 'alone', title: '  ' }])).toEqual({
			ok: false,
			problem: 'no-title'
		});
		expect(
			cleanSteps([
				{ id: 'a', kind: 'alone', title: 'x' },
				{ id: 'a', kind: 'alone', title: 'y' }
			])
		).toEqual({ ok: false, problem: 'repeat' });
		expect(
			cleanSteps(Array.from({ length: 21 }, (_, i) => ({ id: `s${i}`, kind: 'alone', title: 'x' })))
		).toEqual({
			ok: false,
			problem: 'too-many'
		});
	});
});

describe('paths', () => {
	it('shows the starter path until one is published, then the published one', async () => {
		const before = await livePath(db, 'sound');
		expect(before.published).toBe(false);
		expect(before.steps.map((s) => s.kind)).toEqual([
			'video',
			'guide',
			'shadow',
			'beside',
			'alone'
		]);
		const doc = await pathDoc(db, 'sound', 'Pat');
		expect(docSteps(doc)).toEqual(defaultPath('sound').steps);
		const steps = [{ id: 'only', kind: 'alone', title: 'Run it', ref: '' }];
		const saved = await saveDraft(
			db,
			doc.id,
			{ title: 'Sound', body: 'Hello', meta: { steps } },
			'Pat'
		);
		expect(saved.ok).toBe(true);
		expect((await livePath(db, 'sound')).published).toBe(false);
		await publish(db, doc.id, 'Pat');
		const after = await livePath(db, 'sound');
		expect(after).toMatchObject({ published: true, title: 'Sound', body: 'Hello', steps });
		// Opening the editor again reuses the same document.
		expect((await pathDoc(db, 'sound', 'Pat')).id).toBe(doc.id);
	});
	it('counts progress in path order', () => {
		const steps = defaultPath('camera').steps;
		const p = pathProgress(steps, [{ stepId: 'start-video' }, { stepId: 'shadow' }]);
		expect(p).toMatchObject({ done: 2, total: 5 });
		expect(p.next?.id).toBe('start-guide');
	});
});

describe('ticks and sign-offs', () => {
	it('a volunteer ticks and unticks a guide step, but not a Sunday step', async () => {
		expect(await tickSelf(db, 'Sam', 'sound', 'start-guide', true)).toMatchObject({ ok: true });
		expect(await tickSelf(db, 'Sam', 'sound', 'start-guide', true)).toMatchObject({ ok: true });
		expect(await progressFor(db, 'Sam')).toHaveLength(1);
		expect(await tickSelf(db, 'Sam', 'sound', 'shadow', true)).toMatchObject({
			ok: false,
			status: 403
		});
		expect(await tickSelf(db, 'Sam', 'sound', 'nope', true)).toMatchObject({
			ok: false,
			status: 404
		});
		await tickSelf(db, 'Sam', 'sound', 'start-guide', false);
		expect(await progressFor(db, 'Sam')).toHaveLength(0);
	});

	it('shadowing moves Not trained up to Training through setTraining', async () => {
		const s = sheet();
		const r = await signOff(
			{ db, callAction: s.callAction },
			{
				by: 'Pat',
				person: sam,
				job: 'sound',
				stepId: 'shadow',
				sunday: '2026-11-29',
				note: '',
				training: [row()]
			}
		);
		expect(r).toMatchObject({ ok: true });
		expect(s.sent).toEqual([
			{
				action: 'setTraining',
				by: 'Pat',
				name: 'Sam Example',
				job: 'sound',
				value: 'Training',
				expected: 'Not trained'
			}
		]);
		const [mark] = await progressFor(db, 'Sam');
		expect(mark).toMatchObject({
			stepId: 'shadow',
			sunday: '2026-11-29',
			doneBy: 'Pat',
			sheet: 'Training'
		});
	});

	it('doing it alone makes it Trained; an already Trained row is left alone', async () => {
		const s = sheet();
		const deps = { db, callAction: s.callAction };
		const base = { by: 'Pat', person: sam, sunday: '2026-11-29', note: '' };
		await signOff(deps, {
			...base,
			job: 'pro',
			stepId: 'alone',
			training: [row({ pro: 'Training' })]
		});
		expect(s.sent.at(-1)).toMatchObject({ job: 'pro', value: 'Trained', expected: 'Training' });
		await signOff(deps, {
			...base,
			job: 'camera',
			stepId: 'shadow',
			training: [row({ camera: 'Trained' })]
		});
		expect(s.sent).toHaveLength(1);
		expect((await progressFor(db, 'Sam')).find((m) => m.job === 'camera')?.sheet).toBe('unchanged');
	});

	it('keeps the sign-off and says so when the Sheet refuses', async () => {
		const s = sheet({ ok: false, reason: 'stale', current: 'Trained' });
		const r = await signOff(
			{ db, callAction: s.callAction },
			{
				by: 'Pat',
				person: sam,
				job: 'sound',
				stepId: 'beside',
				sunday: '2026-11-29',
				note: '',
				training: [row()]
			}
		);
		expect(r.ok && r.message).toMatch(/changed their mark a moment ago/);
		expect((await progressFor(db, 'Sam'))[0].sheet).toBe('failed');
	});

	it('with no Training row, signs off without writing', async () => {
		const s = sheet();
		const r = await signOff(
			{ db, callAction: s.callAction },
			{
				by: 'Pat',
				person: sam,
				job: 'sound',
				stepId: 'shadow',
				sunday: '2026-11-29',
				note: '',
				training: []
			}
		);
		expect(r.ok && r.message).toMatch(/no training marks yet/);
		expect(s.sent).toHaveLength(0);
	});

	it('refuses self steps, a missing Sunday, and a second sign-off', async () => {
		const s = sheet();
		const deps = { db, callAction: s.callAction };
		const base = { by: 'Pat', person: sam, job: 'sound' as const, note: '', training: [row()] };
		expect(
			await signOff(deps, { ...base, stepId: 'start-guide', sunday: '2026-11-29' })
		).toMatchObject({ ok: false });
		expect(await signOff(deps, { ...base, stepId: 'shadow', sunday: '' })).toMatchObject({
			ok: false
		});
		await signOff(deps, { ...base, stepId: 'shadow', sunday: '2026-11-29' });
		expect(await signOff(deps, { ...base, stepId: 'shadow', sunday: '2026-11-29' })).toMatchObject({
			ok: false,
			status: 409
		});
	});

	it('taking a sign-off back keeps the history row and does not touch the Sheet', async () => {
		const s = sheet();
		await signOff(
			{ db, callAction: s.callAction },
			{
				by: 'Pat',
				person: sam,
				job: 'sound',
				stepId: 'shadow',
				sunday: '2026-11-29',
				note: '',
				training: [row()]
			}
		);
		expect(await undoSignOff(db, 'Pat', 'Sam', 'sound', 'shadow')).toMatchObject({ ok: true });
		expect(await progressFor(db, 'Sam')).toHaveLength(0);
		const all = await db
			.prepare('SELECT undone_by FROM training_progress')
			.all<{ undone_by: string }>();
		expect(all.results).toEqual([{ undone_by: 'Pat' }]);
		expect(s.sent).toHaveLength(1);
	});
});

describe('Photo and Video paths', () => {
	it('start with the rules course, the 101 course, two guides and a leader sign-off', () => {
		for (const job of ['photo', 'video'] as const) {
			const p = defaultPath(job);
			expect(p.title).toBe(`Learning ${job === 'photo' ? 'Photo' : 'Video'}`);
			expect(p.steps.map((s) => s.kind)).toEqual(['course', 'course', 'guide', 'guide', 'beside']);
			expect(p.steps[0].ref).toBe('church-photo-rules');
			expect(p.steps[1].ref).toBe(`${job}-101`);
			const guides = p.steps.filter((s) => s.kind === 'guide');
			expect(guides.every((s) => s.ref.startsWith('creative/'))).toBe(true);
			expect(p.steps.at(-1)?.title).toContain(job);
			// A shape the saver accepts as it is, so a coordinator can publish it unchanged.
			expect(cleanSteps(p.steps)).toEqual({ ok: true, steps: p.steps });
		}
	});

	it('record a sign-off here but never send setTraining to the Sheet', async () => {
		for (const job of ['photo', 'video'] as const) {
			// Every Sunday step kind, so no later path can start writing these jobs to the Sheet.
			for (const kind of ['shadow', 'beside', 'alone'] as const) {
				const d = memoryD1();
				const s = sheet();
				const doc = await pathDoc(d, job, 'Pat');
				const steps = [{ id: 'sunday', kind, title: 'Shoot with someone', ref: '' }];
				await saveDraft(d, doc.id, { title: 'Path', body: '', meta: { steps } }, 'Pat');
				await publish(d, doc.id, 'Pat');
				const r = await signOff(
					{ db: d, callAction: s.callAction },
					{
						by: 'Pat',
						person: sam,
						job,
						stepId: 'sunday',
						sunday: '2026-11-29',
						note: '',
						training: [row()]
					}
				);
				expect(r).toMatchObject({ ok: true });
				expect(s.sent).toEqual([]);
				const [mark] = await progressFor(d, 'Sam');
				expect(mark).toMatchObject({ job, stepId: 'sunday', sheet: 'unchanged' });
			}
		}
	});

	it('signs off the starter beside step without a word to the Sheet', async () => {
		const s = sheet();
		const r = await signOff(
			{ db, callAction: s.callAction },
			{
				by: 'Pat',
				person: sam,
				job: 'video',
				stepId: 'beside',
				sunday: '2026-11-29',
				note: '',
				training: [row()]
			}
		);
		expect(r).toMatchObject({ ok: true });
		expect(s.sent).toEqual([]);
	});
});

describe('signOffsWaiting', () => {
	const person = (rota: string, status = 'On rota') =>
		db.raw
			.prepare('INSERT INTO people (rota, full, status, sort) VALUES (?, ?, ?, 0)')
			.run(rota, rota + ' Example', status);
	const mark = (who: string, stepId: string, kind: string) =>
		db.raw
			.prepare(
				"INSERT INTO training_progress (id, person, job, step_id, kind, note, done_at, done_by) VALUES (?, ?, 'camera', ?, ?, '', '2026-11-01T00:00:00Z', ?)"
			)
			.run(`${who}-${stepId}`, who, stepId, kind, who);

	it('lists someone whose next step is a leader sign-off, and nobody else', async () => {
		const steps = (await livePath(db, 'camera')).steps;
		const first = steps.findIndex((s) => s.kind === 'shadow');
		expect(first).toBeGreaterThan(0);
		person('Sam');
		person('Pat');
		person('Jordan', 'Not on rota');
		for (const s of steps.slice(0, first)) {
			mark('Sam', s.id, s.kind);
			mark('Jordan', s.id, s.kind);
		}
		// Pat has only just started: the next step is still theirs.
		mark('Pat', steps[0].id, steps[0].kind);
		expect(await signOffsWaiting(db)).toEqual([{ person: 'Sam', job: 'Camera', key: 'camera' }]);
	});

	it('is empty when nobody has started', async () => {
		person('Sam');
		expect(await signOffsWaiting(db)).toEqual([]);
	});
});
