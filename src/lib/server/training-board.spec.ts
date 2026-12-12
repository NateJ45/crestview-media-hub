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
import { memoryD1 } from './d1-sqlite.testutil';
import { boardMove } from './training-board';
import { progressFor } from './training-paths';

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
