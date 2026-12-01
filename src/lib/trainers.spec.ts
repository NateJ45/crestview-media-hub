import { describe, expect, it } from 'vitest';
import {
	MODE_LABELS,
	TRAINERS,
	guideTrainer,
	lessonTrainer,
	mayOpenTrainers,
	modeFrom,
	modeHrefs,
	pathStartHref,
	trainerById,
	trainerCardsFor,
	trainerForJob
} from './trainers.js';
import { drillById } from './practice/drills.js';

const job = (j: string, mine: boolean) => ({ job: j, mine });

describe('trainerCardsFor (who gets which Academy card)', () => {
	it('gives no lead to someone on no relevant job, and lists all three calmly', () => {
		expect(trainerCardsFor([])).toEqual({ lead: null, rest: ['desk', 'slides', 'stream'] });
		expect(trainerCardsFor([job('photo', true), job('sound', false)]).lead).toBeNull();
	});
	it('leads with the trainer for a job the person is learning or trained on', () => {
		expect(trainerCardsFor([job('pro', true)])).toEqual({
			lead: 'slides',
			rest: ['desk', 'stream']
		});
		expect(trainerCardsFor([job('camera', true)]).lead).toBe('stream');
		expect(trainerCardsFor([job('stream', true)]).lead).toBe('stream');
	});
	it('never shows more than one lead card', () => {
		const all = [job('sound', true), job('pro', true), job('stream', true)];
		const r = trainerCardsFor(all);
		expect(r.lead).toBe('desk');
		expect(r.rest).toEqual(['slides', 'stream']);
	});
	it('prefers the job of the next path step when it is one of theirs', () => {
		const all = [job('sound', true), job('pro', true)];
		expect(trainerCardsFor(all, 'pro').lead).toBe('slides');
		// A next step on a job that is not theirs changes nothing.
		expect(trainerCardsFor(all, 'stream').lead).toBe('desk');
	});
});

describe('the registry', () => {
	it('has one entry per trainer with the fields every way in needs', () => {
		for (const t of TRAINERS) {
			expect(t.title && t.line && t.action && t.aside && t.start, t.id).toBeTruthy();
			expect(t.href.startsWith('/my/learn/'), t.id).toBe(true);
			expect(drillById(t.drill), t.id).toBeTruthy();
			const ids = t.modes.map((m) => m.id).filter((m) => m !== '3d');
			expect(ids, t.id).toEqual(['explore', 'try', 'check']);
			for (const m of t.modes.filter((m) => m.id !== '3d'))
				expect(m.label).toBe(MODE_LABELS[m.id as 'explore']);
		}
	});
	it('maps every job path with a trainer', () => {
		expect(trainerForJob('sound')?.id).toBe('desk');
		expect(trainerForJob('pro')?.id).toBe('slides');
		expect(trainerForJob('stream')?.id).toBe('stream');
		expect(trainerForJob('camera')?.id).toBe('stream');
		expect(trainerForJob('photo')).toBeNull();
	});
	it('starts the Camera path at the shots part', () => {
		const s = trainerById('stream')!;
		expect(pathStartHref(s, 'camera')).toBe('/my/learn/stream?mode=try&part=shots');
		expect(pathStartHref(s, 'stream')).toBe('/my/learn/stream');
	});
	it('is closed to worship-only readers and church staff', () => {
		expect(mayOpenTrainers(['volunteer'])).toBe(true);
		expect(mayOpenTrainers(['worship'])).toBe(false);
		expect(mayOpenTrainers(['guest', 'viewer'])).toBe(false);
		expect(mayOpenTrainers(undefined)).toBe(false);
	});
});

describe('guide and lesson links', () => {
	it('links a guide of the trainer area that talks about its screen', () => {
		const g = (area: string, body: string, jobs: string[] = []) =>
			guideTrainer({ area, jobs, title: 'Placeholder', body });
		expect(g('slides', 'Open the playlist.')).toBe('slides');
		expect(g('stream', 'Start OBS.')).toBe('stream');
		expect(g('cameras', 'Frame the shot.')).toBe('stream');
		expect(g('sound', 'Bring the fader up.')).toBe('desk');
		expect(g('rooms', 'The stream starts.', ['pp'])).toBeNull();
		expect(g('slides', 'Batteries first.')).toBeNull();
		expect(g('history', 'The desk.')).toBeNull();
	});
	it('links a lesson of a course for that job', () => {
		expect(lessonTrainer('pro', 'Lyrics', 'Placeholder.')).toBe('slides');
		expect(lessonTrainer('camera', 'Shots', 'Placeholder.')).toBe('stream');
		expect(lessonTrainer('pro', 'Arrive early', 'Placeholder.')).toBeNull();
		expect(lessonTrainer(null, 'Slides', 'x')).toBeNull();
	});
});

describe('the mode switch', () => {
	it('reads the mode from the address, Explore by default', () => {
		const p = (q: string) => new URLSearchParams(q);
		expect(modeFrom(p(''))).toBe('explore');
		expect(modeFrom(p('mode=try'))).toBe('try');
		expect(modeFrom(p('mode=check'))).toBe('check');
		expect(modeFrom(p('mode=3d'))).toBe('explore');
	});
	it('gives the same three tabs in the same order, keeping the page parameters', () => {
		const t = modeHrefs(new URL('http://x/my/learn/stream?s=contemp&mode=try&part=shots'));
		expect(t.map((x) => x.label)).toEqual(['Explore', 'Try it', 'Check yourself']);
		expect(t.map((x) => x.href)).toEqual([
			'/my/learn/stream?s=contemp',
			'/my/learn/stream?s=contemp&mode=try',
			'/my/learn/stream?s=contemp&mode=check'
		]);
		expect(modeHrefs(new URL('http://x/my/learn/desk?c=gain'))[0].href).toBe('/my/learn/desk');
	});
});
