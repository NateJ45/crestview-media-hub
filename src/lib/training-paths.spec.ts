import { describe, expect, it } from 'vitest';
import {
	leaderNextNote,
	leaderStepHint,
	leaderWords,
	siteName,
	waitingForSignOff
} from './training-paths.js';

describe('leaderWords', () => {
	it('joins first names with "or"', () => {
		expect(leaderWords(['Sam', 'Pat'])).toEqual({ names: 'Sam or Pat', one: false });
		expect(leaderWords(['Sam', 'Pat', 'Jordan']).names).toBe('Sam, Pat or Jordan');
		expect(leaderWords(['Sam Example']).names).toBe('Sam');
	});
	it('says "A leader" for an empty list', () => {
		expect(leaderWords([])).toEqual({ names: 'A leader', one: true });
		expect(leaderWords(undefined).names).toBe('A leader');
		expect(leaderWords(['  ', '']).names).toBe('A leader');
	});
	it('drops repeats', () => {
		expect(leaderWords(['Sam', 'Sam Two']).names).toBe('Sam');
	});
});

describe('leader step words', () => {
	it('says when the step is signed off, and that they have been told once ready', () => {
		const w = leaderWords(['Sam', 'Pat']);
		expect(leaderStepHint(w, false)).toBe(
			'Sam or Pat sign this off after you have done it on a Sunday.'
		);
		expect(leaderStepHint(w, true)).toBe(
			"You're ready. Sam or Pat have been told and will sign this off on a Sunday you serve."
		);
	});
	it('takes the singular verb for "A leader"', () => {
		const w = leaderWords([]);
		expect(leaderStepHint(w, false)).toBe(
			'A leader signs this off after you have done it on a Sunday.'
		);
		expect(leaderStepHint(w, true)).toContain('A leader has been told');
		expect(leaderNextNote('Shadow Sam', w)).toBe('Next: Shadow Sam. A leader signs it off.');
	});
	it('words the bar note with names', () => {
		expect(leaderNextNote('Run it', leaderWords(['Sam', 'Pat']))).toBe(
			'Next: Run it. Sam or Pat sign it off.'
		);
	});
});

describe('siteName', () => {
	it('names common and plain hosts', () => {
		expect(siteName('https://www.youtube.com/watch?v=x')).toBe('YouTube');
		expect(siteName('https://youtu.be/x')).toBe('YouTube');
		expect(siteName('https://learn.example.com/a')).toBe('Example');
		expect(siteName('https://example.co.uk/a')).toBe('Example');
	});
	it('gives null where the host has no name', () => {
		expect(siteName('')).toBeNull();
		expect(siteName('not a link')).toBeNull();
		expect(siteName('https://localhost/a')).toBeNull();
		expect(siteName('http://192.168.0.1/a')).toBeNull();
		expect(siteName('mailto:sam@example.com')).toBeNull();
	});
});

describe('waitingForSignOff (the leaders queue and the "have been told" line)', () => {
	const steps = [
		{ id: 'read', kind: 'guide' as const, title: 'Read', ref: 'sound/basics' },
		{ id: 'shadow', kind: 'shadow' as const, title: 'Shadow', ref: '' },
		{ id: 'solo', kind: 'alone' as const, title: 'On your own', ref: '' }
	];
	it('is true only when the next step by stored ticks is a leader step', () => {
		expect(waitingForSignOff(steps, [{ stepId: 'read' }], 'Training')).toBe(true);
		expect(waitingForSignOff(steps, [{ stepId: 'read' }, { stepId: 'shadow' }], '')).toBe(true);
	});
	it('is false before the path is started, once Trained, or when it is finished', () => {
		expect(waitingForSignOff(steps, [], 'Training')).toBe(false);
		expect(waitingForSignOff(steps, [{ stepId: 'read' }], ' Trained ')).toBe(false);
		expect(waitingForSignOff(steps, [{ stepId: 'shadow' }], '')).toBe(false);
		expect(
			waitingForSignOff(steps, [{ stepId: 'read' }, { stepId: 'shadow' }, { stepId: 'solo' }], '')
		).toBe(false);
	});
});
