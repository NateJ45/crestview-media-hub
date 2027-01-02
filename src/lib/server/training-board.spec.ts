// A Training board move goes through the existing sign-off path and nowhere else. Placeholder
// names only. Pure rules are tested first, then the server move over the real migrations.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Action, ActionResult, Person, Training } from '#lib/rota-types.js';
import {
	canMoveUp,
	checkBoardMove,
	lastSunday,
	stageOfLevel,
	stepKindsFor
} from '#lib/training-board.js';
import type { TrainingJob } from '#lib/admin-info.js';
import { trainingJobOf } from '#lib/slots.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listTraining, servicesInRange } from './db';
import { seedRota } from './rota-seed.testutil';
import { boardMove, signOffRow, takeBackRow, trainingBoardData } from './training-board';
import { progressFor, tickSelf } from './training-paths';

describe('rules', () => {
	it('reads the Training tab words as three stages', () => {
		expect(stageOfLevel('Trained')).toBe('trained');
		expect(stageOfLevel('Training')).toBe('learning');
		expect(stageOfLevel('Not trained')).toBe('not');
		expect(stageOfLevel('')).toBe('not');
	});
	it('moves only up', () => {
		expect(canMoveUp('not', 'learning')).toBe(true);
		expect(canMoveUp('not', 'trained')).toBe(true);
		expect(canMoveUp('learning', 'trained')).toBe(true);
		expect(canMoveUp('trained', 'learning')).toBe(false);
		expect(canMoveUp('learning', 'not')).toBe(false);
		expect(canMoveUp('learning', 'learning')).toBe(false);
	});
	it('maps each column to the Sunday step that makes it', () => {
		expect(stepKindsFor('trained')).toEqual(['alone']);
		expect(stepKindsFor('learning')).toEqual(['shadow', 'beside']);
		expect(stepKindsFor('not')).toEqual([]);
	});
	it('refuses a downward move, a sideways one and an unknown column', () => {
		expect(checkBoardMove('Trained', 'learning')).toMatchObject({ ok: false });
		expect(checkBoardMove('Training', 'not')).toMatchObject({ ok: false });
		expect(checkBoardMove('Training', 'learning')).toMatchObject({ ok: false });
		expect(checkBoardMove('', 'nonsense')).toMatchObject({ ok: false });
		expect(checkBoardMove('', 'trained')).toEqual({ ok: true, kinds: ['alone'] });
	});
	it('defaults the sign-off to the last Sunday', () => {
		expect(lastSunday('2026-11-22')).toBe('2026-11-22');
		expect(lastSunday('2026-11-25')).toBe('2026-11-22');
		expect(lastSunday('2026-11-21')).toBe('2026-11-15');
	});
});

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const sam: Person = {
	rota: 'Sam',
	full: 'Sam Example',
	status: 'On rota',
	email: '',
	services: '',
	maxPerMonth: '',
	best: '',
	prefs: {} as Person['prefs'],
	until: null,
	colour: ''
};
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
	return { sent, callAction: async (a: Action) => (sent.push(a), result) };
}
const input = (over: Record<string, unknown> = {}, training = [row()]) => ({
	by: 'Alex',
	name: 'Sam Example',
	job: 'sound',
	to: 'learning',
	sunday: '2026-11-22',
	training,
	people: [sam],
	...over
});

describe('boardMove', () => {
	it('moves Not started to Learning through setTraining with the copy as expected', async () => {
		const s = sheet();
		const r = await boardMove({ db, callAction: s.callAction }, input());
		expect(r.ok).toBe(true);
		expect(s.sent).toEqual([
			{
				action: 'setTraining',
				by: 'Alex',
				name: 'Sam Example',
				job: 'sound',
				value: 'Training',
				expected: 'Not trained'
			}
		]);
		const marks = await progressFor(db, 'Sam');
		expect(marks).toHaveLength(1);
		expect(marks[0]).toMatchObject({ stepId: 'shadow', doneBy: 'Alex' });
	});

	it('moves Learning to Trained with the "alone" step', async () => {
		const s = sheet();
		const r = await boardMove(
			{ db, callAction: s.callAction },
			input({ to: 'trained' }, [row({ sound: 'Training' })])
		);
		expect(r.ok).toBe(true);
		expect(s.sent[0]).toMatchObject({ value: 'Trained', expected: 'Training' });
		expect((await progressFor(db, 'Sam'))[0]).toMatchObject({ stepId: 'alone' });
	});

	it('refuses a downward move on the server, writing nothing', async () => {
		const s = sheet();
		for (const [level, to] of [
			['Trained', 'learning'],
			['Trained', 'not'],
			['Training', 'not'],
			['Training', 'learning']
		]) {
			const r = await boardMove(
				{ db, callAction: s.callAction },
				input({ to }, [row({ sound: level })])
			);
			expect(r).toMatchObject({ ok: false, status: 400 });
		}
		expect(s.sent).toEqual([]);
		expect(await progressFor(db, 'Sam')).toEqual([]);
	});

	it('refuses a bad job, a bad column, a stranger and a name with no Roster match', async () => {
		const s = sheet();
		const deps = { db, callAction: s.callAction };
		expect(await boardMove(deps, input({ job: 'drums' }))).toMatchObject({
			ok: false,
			status: 400
		});
		expect(await boardMove(deps, input({ to: 'sideways' }))).toMatchObject({ ok: false });
		expect(await boardMove(deps, input({ name: 'Nobody' }))).toMatchObject({
			ok: false,
			status: 404
		});
		expect(await boardMove(deps, input({ people: [] }))).toMatchObject({ ok: false, status: 409 });
		expect(s.sent).toEqual([]);
	});

	it('takes the sign-off back when the Sheet says no, so the move can be tried again', async () => {
		const down = sheet({ ok: false, reason: 'unavailable' as never });
		const r = await boardMove({ db, callAction: down.callAction }, input());
		expect(r).toMatchObject({ ok: false, status: 502 });
		expect(await progressFor(db, 'Sam')).toEqual([]);
		const again = await boardMove({ db, callAction: sheet().callAction }, input());
		expect(again.ok).toBe(true);
	});

	it('behaves as a sign-off does in fixture mode: no Sheet, nothing changes, the card goes back', async () => {
		const fixture = sheet({
			ok: false,
			reason: 'forbidden',
			message: 'No Sheet connected yet (fixture mode)'
		});
		const r = await boardMove({ db, callAction: fixture.callAction }, input());
		expect(r.ok).toBe(false);
		expect(await progressFor(db, 'Sam')).toEqual([]);
	});

	it('tells the card to go back when the Training tab moved in the Sheet', async () => {
		const stale = sheet({ ok: false, reason: 'stale' });
		const r = await boardMove({ db, callAction: stale.callAction }, input());
		expect(r).toMatchObject({ ok: false });
		if (!r.ok) expect(r.message).toContain('changed this mark a moment ago');
	});
});

describe('signOffRow and its Undo', () => {
	const press = (over: Record<string, unknown> = {}, training = [row()]) => ({
		by: 'Alex',
		person: 'Sam',
		job: 'sound',
		step: 'shadow',
		sunday: '2026-11-22',
		was: training[0]?.sound ?? '',
		training,
		people: [sam],
		...over
	});

	it('signs off the step on the row for the day on the row', async () => {
		const s = sheet();
		const r = await signOffRow({ db, callAction: s.callAction }, press());
		expect(r.ok).toBe(true);
		expect(s.sent).toEqual([
			{
				action: 'setTraining',
				by: 'Alex',
				name: 'Sam Example',
				job: 'sound',
				value: 'Training',
				expected: 'Not trained'
			}
		]);
		expect(await progressFor(db, 'Sam')).toMatchObject([
			{ stepId: 'shadow', sunday: '2026-11-22', doneBy: 'Alex' }
		]);
	});

	it('Undo takes the record back and puts the mark back to what it said', async () => {
		const s = sheet();
		const deps = { db, callAction: s.callAction };
		await signOffRow(deps, press({ step: 'alone' }, [row({ sound: 'Training' })]));
		// The page has read the new mark by the time Undo is pressed: `was` carries the old one.
		const r = await takeBackRow(
			deps,
			press({ step: 'alone', was: 'Training' }, [row({ sound: 'Trained' })])
		);
		expect(r).toMatchObject({ ok: true, message: 'Taken back.' });
		expect(s.sent[1]).toMatchObject({ value: 'Training', expected: 'Trained' });
		expect(await progressFor(db, 'Sam')).toEqual([]);
	});

	it('Undo leaves the mark alone when that sign-off never moved it', async () => {
		const s = sheet();
		const deps = { db, callAction: s.callAction };
		const learning = [row({ sound: 'Training' })];
		await signOffRow(deps, press({ step: 'beside' }, learning));
		expect(s.sent).toEqual([]);
		expect(await takeBackRow(deps, press({ step: 'beside' }, learning))).toMatchObject({
			ok: true
		});
		expect(s.sent).toEqual([]);
	});

	it('Undo says so when somebody else has changed the mark since', async () => {
		await signOffRow({ db, callAction: sheet().callAction }, press());
		const stale = sheet({ ok: false, reason: 'stale' });
		const r = await takeBackRow({ db, callAction: stale.callAction }, press());
		expect(r).toMatchObject({ ok: false });
		if (!r.ok) expect(r.message).toContain('Change it under Levels');
		expect(await progressFor(db, 'Sam')).toEqual([]);
	});

	it('refuses a stranger, a job nobody trains for and a step people tick themselves', async () => {
		const s = sheet();
		const deps = { db, callAction: s.callAction };
		expect(await signOffRow(deps, press({ person: 'Nobody' }))).toMatchObject({ status: 404 });
		expect(await signOffRow(deps, press({ job: 'drums' }))).toMatchObject({ status: 400 });
		expect(await signOffRow(deps, press({ step: 'start-guide' }))).toMatchObject({ status: 400 });
		expect(s.sent).toEqual([]);
	});

	it('is all or nothing: with no mark saved there is no sign-off either', async () => {
		const down = sheet({ ok: false, reason: 'unavailable' as never });
		const r = await signOffRow({ db, callAction: down.callAction }, press());
		expect(r).toMatchObject({ ok: false, status: 502 });
		expect(await progressFor(db, 'Sam')).toEqual([]);
	});
});

describe('trainingBoardData', () => {
	it('lists who is under way, with the last day they were on the job', async () => {
		await seedRota(db);
		const [service] = (await servicesInRange(db, '2000-01-01', '2100-01-01')).filter((s) =>
			Object.values(s.slots).some((v) => v)
		);
		const [slot, person] = Object.entries(service.slots).find(
			([k, v]) => v && ['camera', 'sound', 'pro', 'stream'].includes(trainingJobOf(k))
		)!;
		const job = trainingJobOf(slot) as TrainingJob;
		await tickSelf(db, String(person), job, 'start-video', true);
		await tickSelf(db, String(person), job, 'start-guide', true);
		const { learners } = await trainingBoardData(db, service.date);
		const mine = learners.filter((l) => l.person === person && l.job === job);
		// Somebody already marked Trained for the job they hold has nothing left to sign off.
		const level = (await listTraining(db)).find((t) => t.name.startsWith(String(person)))?.[job];
		if (level === 'Trained') expect(mine).toEqual([]);
		else expect(mine).toMatchObject([{ ready: true, step: 'shadow', been: service.date }]);
	});
});
