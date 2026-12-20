// Assigned learning, the pure words: states, dates, the board's one state per person.
import { describe, expect, it } from 'vitest';
import {
	assignHref,
	boardState,
	cleanDue,
	cleanNote,
	courseState,
	dueWords,
	giveParam,
	guideState,
	isPast,
	linkState,
	NOTE_MAX,
	pathState,
	BOARD_WORDS,
	STATE_WORDS
} from './learning-assign';

describe('states', () => {
	it('course, guide, path and link', () => {
		expect(courseState({ done: 0, passed: false, tried: false })).toBe('assigned');
		expect(courseState({ done: 1, passed: false, tried: false })).toBe('started');
		expect(courseState({ done: 0, passed: false, tried: true })).toBe('started');
		expect(courseState({ done: 0, passed: true, tried: true })).toBe('done');
		expect(guideState(null)).toBe('assigned');
		expect(guideState({ percent: 10, readAt: null })).toBe('started');
		expect(guideState({ percent: 100, readAt: 'x' })).toBe('done');
		expect(pathState(0, 5)).toBe('assigned');
		expect(pathState(2, 5)).toBe('started');
		expect(pathState(5, 5)).toBe('done');
		expect(pathState(0, 0)).toBe('assigned');
		expect(linkState(null)).toBe('assigned');
		expect(linkState('x')).toBe('done');
	});
});

describe('dates and notes', () => {
	it('a by date is empty, or a real day from today on', () => {
		expect(cleanDue('', '2027-03-01')).toBe('');
		expect(cleanDue('2027-03-01', '2027-03-01')).toBe('2027-03-01');
		expect(cleanDue('2027-02-28', '2027-03-01')).toBeNull();
		expect(cleanDue('2027-02-30', '2027-03-01')).toBeNull();
		expect(cleanDue('soon', '2027-03-01')).toBeNull();
	});
	it('notes are one tidy line, limited', () => {
		expect(cleanNote('  a\n\n  b  ')).toBe('a b');
		expect(cleanNote('x'.repeat(NOTE_MAX + 50))).toHaveLength(NOTE_MAX);
	});
	it('words are calm: no overdue, late or red', () => {
		expect(dueWords('2027-03-10', 'assigned', '2027-03-01')).toBe('By Mar 10');
		expect(dueWords('2027-03-10', 'assigned', '2027-03-11')).toBe('Past the date (Mar 10)');
		expect(dueWords('2027-03-10', 'done', '2027-03-11')).toBe('By Mar 10');
		expect(dueWords('', 'assigned', '2027-03-11')).toBe('');
		expect(isPast('2027-03-10', 'done', '2027-03-11')).toBe(false);
		const all = [...Object.values(STATE_WORDS), ...Object.values(BOARD_WORDS)].join(' ');
		expect(all).not.toMatch(/overdue|late|behind|fail|red/i);
	});
});

describe('the board', () => {
	const today = '2027-03-05';
	it('none, assigned, started, done, past in that precedence', () => {
		expect(boardState([], today)).toBe('none');
		expect(boardState([{ state: 'assigned', due: '' }], today)).toBe('assigned');
		expect(
			boardState(
				[
					{ state: 'assigned', due: '' },
					{ state: 'started', due: '' }
				],
				today
			)
		).toBe('started');
		expect(boardState([{ state: 'done', due: '2027-03-01' }], today)).toBe('done');
		expect(
			boardState(
				[
					{ state: 'started', due: '2027-03-01' },
					{ state: 'done', due: '' }
				],
				today
			)
		).toBe('past');
	});
});

describe('Assign on a course or a guide', () => {
	it('opens Assigned learning on the thing, and reads it back', () => {
		const href = assignHref('course', 'sound-basics');
		expect(href).toBe('/my/learn/team?view=assigned&give=course%3Asound-basics');
		const q = new URL(href, 'https://hub.test').searchParams.get('give');
		expect(giveParam(q)).toEqual({ kind: 'course', ref: 'sound-basics' });
		expect(giveParam('guide:team/how-to')).toEqual({ kind: 'guide', ref: 'team/how-to' });
	});
	it('ignores anything that is not a kind and a ref', () => {
		expect(giveParam(null)).toBeNull();
		expect(giveParam('')).toBeNull();
		expect(giveParam('sermon:x')).toBeNull();
		expect(giveParam('course:')).toBeNull();
	});
});
