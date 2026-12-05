import { describe, expect, it } from 'vitest';
import {
	isStuck,
	pipelineOf,
	type PipeClaim,
	type PipeMedia,
	type PipePost
} from './shoot-pipeline.js';

// Placeholder shoots only: never real rooms, people or pictures.
const TODAY = '2026-12-04';
const shoot = { id: 's1', date: '2026-11-20', title: 'Harvest supper' };
const claim = (over: Partial<PipeClaim> = {}): PipeClaim => ({
	shootId: 's1',
	uploadedAt: null,
	archivedAt: null,
	...over
});
const pic = (over: Partial<PipeMedia> = {}): PipeMedia => ({
	shootId: 's1',
	status: 'active',
	alt: 'A table laid for supper',
	releaseOnFile: true,
	releaseBy: 'Pat',
	held: false,
	createdAt: '2026-11-21T10:00:00Z',
	updatedAt: '2026-11-21T10:00:00Z',
	...over
});
const post = (over: Partial<PipePost> = {}): PipePost => ({
	shootId: 's1',
	state: 'idea',
	postedAt: null,
	updatedAt: '2026-11-22T10:00:00Z',
	archivedAt: null,
	...over
});
const lamps = (p: ReturnType<typeof pipelineOf>) => p.steps.map((s) => s.lamp);

describe('pipelineOf', () => {
	it('before the shoot day nothing is reached and nothing waits', () => {
		const p = pipelineOf({ ...shoot, date: '2026-12-10' }, [claim()], [], [], TODAY);
		expect(p.furthest).toBeNull();
		expect(p.waiting).toBeNull();
		expect(p.summary).toBe('Not shot yet');
		expect(p.steps.every((s) => s.words === 'Not yet')).toBe(true);
	});

	it('no linked media: falls back to the claims marked uploaded', () => {
		const p = pipelineOf(
			shoot,
			[claim({ uploadedAt: '2026-11-21T09:00:00Z' }), claim()],
			[],
			[],
			TODAY
		);
		expect(p.steps[1]).toMatchObject({ lamp: 'part', words: '1 of 2 said uploaded' });
		expect(p.steps[2].words).toBe('Not linked');
		expect(p.steps[3].words).toBe('Not linked');
		expect(p.waiting).toBe('uploaded');
		expect(p.waitingWords).toBe('1 upload not marked yet');
	});

	it('every claim marked but nothing linked: not a waiting step', () => {
		const p = pipelineOf(shoot, [claim({ uploadedAt: '2026-11-21T09:00:00Z' })], [], [], TODAY);
		expect(p.furthest).toBe('uploaded');
		expect(p.waiting).toBeNull();
		expect(p.summary).toBe('Pictures are up, not linked in the library');
	});

	it('counts details and releases from linked items', () => {
		const p = pipelineOf(
			shoot,
			[claim({ uploadedAt: '2026-11-21T09:00:00Z' })],
			[pic(), pic({ alt: '', releaseOnFile: false, releaseBy: '' }), pic({ releaseOnFile: false })],
			[],
			TODAY
		);
		expect(p.steps[1].words).toBe('3 uploaded');
		expect(p.steps[2]).toMatchObject({ lamp: 'part', words: '2 with details' });
		expect(p.steps[3]).toMatchObject({ lamp: 'part', words: '1 released' });
		expect(p.waiting).toBe('details');
		expect(p.waitingWords).toBe('1 waiting for details');
	});

	it('held pictures show as held and never block the release step', () => {
		const p = pipelineOf(shoot, [claim()], [pic(), pic({ held: true })], [], TODAY);
		expect(p.steps[3]).toMatchObject({ lamp: 'done', words: '1 released, 1 held' });
		expect(p.waiting).toBeNull();
		expect(p.summary).toBe('Ready for the desk');
		// Never why or who: the words carry a count only.
		expect(JSON.stringify(p)).not.toMatch(/under|18|minor/i);
	});

	it('every picture held: the step is done, with the held count', () => {
		const p = pipelineOf(shoot, [claim()], [pic({ held: true })], [], TODAY);
		expect(p.steps[3]).toMatchObject({ lamp: 'done', words: '1 held' });
	});

	it('waits on releases', () => {
		const p = pipelineOf(shoot, [claim()], [pic({ releaseOnFile: false }), pic()], [], TODAY);
		expect(p.waiting).toBe('released');
		expect(p.summary).toBe('Waiting on releases');
		expect(p.waitingWords).toBe('1 waiting for a release');
	});

	it('a post with no shoot, or another shoot, is not counted', () => {
		const p = pipelineOf(
			shoot,
			[claim()],
			[pic()],
			[post({ shootId: null }), post({ shootId: 's2', state: 'posted' })],
			TODAY
		);
		expect(p.steps[4]).toMatchObject({ lamp: 'none', words: 'Not yet' });
		expect(p.steps[5].lamp).toBe('none');
	});

	it('posts by state, then posted', () => {
		const making = pipelineOf(
			shoot,
			[claim()],
			[pic()],
			[post(), post({ state: 'making' }), post({ state: 'ready' })],
			TODAY
		);
		expect(making.steps[4]).toMatchObject({
			lamp: 'part',
			words: '1 idea, 1 being made, 1 ready'
		});
		expect(making.waiting).toBe('desk');
		const done = pipelineOf(
			shoot,
			[claim()],
			[pic()],
			[post({ state: 'posted', postedAt: '2026-11-25T10:00:00Z' })],
			TODAY
		);
		expect(lamps(done)).toEqual(['done', 'done', 'done', 'done', 'done', 'done']);
		expect(done.furthest).toBe('posted');
		expect(done.summary).toBe('All posted');
		expect(done.waiting).toBeNull();
	});

	it('an archived claim counts for nothing', () => {
		const p = pipelineOf(shoot, [claim({ archivedAt: '2026-11-19T10:00:00Z' })], [], [], TODAY);
		expect(p.steps[0].lamp).toBe('none');
		expect(p.waiting).toBeNull();
	});

	it('archived posts and library items are ignored', () => {
		const p = pipelineOf(
			shoot,
			[claim()],
			[pic({ status: 'archived' })],
			[post({ archivedAt: '2026-11-23T10:00:00Z' })],
			TODAY
		);
		expect(p.pictures).toBe(0);
		expect(p.steps[4].lamp).toBe('none');
	});

	it('words carry counts, never names', () => {
		const p = pipelineOf(
			shoot,
			[claim({ uploadedAt: '2026-11-21T09:00:00Z' })],
			[pic({ releaseBy: 'Jordan' })],
			[],
			TODAY
		);
		expect(JSON.stringify(p)).not.toContain('Jordan');
	});
});

describe('isStuck', () => {
	it('stuck after seven quiet days past the shoot', () => {
		const p = pipelineOf(shoot, [claim()], [pic({ releaseOnFile: false })], [], TODAY);
		expect(p.lastMoved).toBe('2026-11-21');
		expect(isStuck(p, shoot.date, TODAY)).toBe(true);
	});

	it('not stuck while things are still moving', () => {
		const p = pipelineOf(
			shoot,
			[claim()],
			[pic({ releaseOnFile: false, updatedAt: '2026-12-01T10:00:00Z' })],
			[],
			TODAY
		);
		expect(isStuck(p, shoot.date, TODAY)).toBe(false);
	});

	it('not stuck within seven days of the shoot, or with nothing waiting', () => {
		const recent = { ...shoot, date: '2026-12-01' };
		const p = pipelineOf(recent, [claim()], [], [], TODAY);
		expect(isStuck(p, recent.date, TODAY)).toBe(false);
		const done = pipelineOf(shoot, [claim()], [pic()], [], TODAY);
		expect(isStuck(done, shoot.date, TODAY)).toBe(false);
	});
});
