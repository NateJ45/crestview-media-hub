import { describe, expect, it } from 'vitest';
import {
	firstJob,
	leaderNextNote,
	leaderStepHint,
	leaderWords,
	siteName,
	stepDoor,
	waitingForSignOff
} from './training-paths.js';

describe('leaderWords', () => {
	it('joins first names with "or"', () => {
		expect(leaderWords(['Sam', 'Pat'])).toEqual({
			names: 'Sam or Pat',
			all: 'Sam and Pat',
			one: false
		});
		expect(leaderWords(['Sam', 'Pat', 'Jordan']).names).toBe('Sam, Pat or Jordan');
		expect(leaderWords(['Sam Example']).names).toBe('Sam');
	});
	it('says "A leader" for an empty list', () => {
		expect(leaderWords([])).toEqual({ names: 'A leader', all: 'A leader', one: true });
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
			'Sam or Pat signs this off after you have done it on a Sunday.'
		);
		expect(leaderStepHint(w, true)).toBe(
			"You're ready. Sam and Pat have been told, and one of them will sign this off on a Sunday you serve."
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
			'Next: Run it. Sam or Pat signs it off.'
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

describe('stepDoor: every step opens the thing it names', () => {
	it('opens what a leader linked, and nothing for a Sunday step or an empty link', () => {
		expect(stepDoor({ kind: 'guide', ref: 'slides' })).toEqual({
			href: '/wiki/slides',
			label: 'Open the guide'
		});
		expect(stepDoor({ kind: 'course', ref: 'photo-101' })?.href).toBe('/my/learn/c/photo-101');
		expect(stepDoor({ kind: 'video', ref: 'https://youtu.be/x' })).toMatchObject({
			label: 'Watch the video on YouTube',
			out: true
		});
		expect(stepDoor({ kind: 'guide', ref: '' })).toBeNull();
		expect(stepDoor({ kind: 'shadow', ref: '' })).toBeNull();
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
		// A passed course is its step done, as it is on the person's own path.
		const photo = [
			{ id: 'course', kind: 'course' as const, title: 'Pass the course', ref: 'photo-101' },
			{ id: 'beside', kind: 'beside' as const, title: 'Shoot with a leader', ref: '' }
		];
		expect(waitingForSignOff(photo, [], '')).toBe(false);
		expect(waitingForSignOff(photo, [], '', new Set(['photo-101']))).toBe(true);
		expect(waitingForSignOff(photo, [], 'Trained', new Set(['photo-101']))).toBe(false);
		expect(waitingForSignOff(steps, [{ stepId: 'read' }], ' Trained ')).toBe(false);
		expect(waitingForSignOff(steps, [{ stepId: 'shadow' }], '')).toBe(false);
		expect(
			waitingForSignOff(steps, [{ stepId: 'read' }, { stepId: 'shadow' }, { stepId: 'solo' }], '')
		).toBe(false);
	});
});

describe('firstJob: where My jobs opens (flow audit 8)', () => {
	const p = (job: string, level = '', done = 0) => ({ job, level, done, total: 5 });
	const list = [p('camera'), p('sound', 'Trained'), p('pro', 'Training', 2), p('stream')];
	it('opens on the soonest rostered job not trained yet, before the one being learned', () => {
		expect(firstJob(list, false, false, ['camera', 'pro'])).toBe('camera');
	});
	it('skips a rostered job already trained', () => {
		expect(firstJob(list, false, false, ['sound', 'stream'])).toBe('stream');
	});
	it('keeps the old order when every job ahead is trained, or there are none', () => {
		expect(firstJob(list, false, false, ['sound'])).toBe('pro');
		expect(firstJob(list, false, false, [])).toBe('pro');
	});
	it('falls back to the job they are next on when nothing else says', () => {
		const fresh = [p('camera'), p('sound', 'Trained'), p('pro', 'Trained')];
		expect(firstJob(fresh, false, false, ['pro'])).toBe('pro');
		expect(firstJob([p('camera', 'Trained'), p('pro', 'Trained')], false, false, ['pro'])).toBe(
			'pro'
		);
	});
	it('in the Creative workspace, AV jobs ahead do not pull it away from Photo and Video', () => {
		expect(firstJob([p('camera'), p('photo'), p('video')], true, true, ['camera'])).toBe('photo');
	});
});
