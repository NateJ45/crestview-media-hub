// The top of Team training: who is ready for a leader, who is on the way and for how long.
// Placeholder names only.
import { describe, expect, it } from 'vitest';
import {
	busiestJob,
	howLong,
	learnersNow,
	onStepWords,
	readyWords,
	sundayWords,
	type DayOn,
	type PathNow
} from './training-now.js';

const TODAY = '2027-01-02';
type Done = Record<string, string | { at: string; sunday: string }>;

const path = (over: Partial<PathNow> = {}, done: Done = {}): PathNow => ({
	job: 'camera',
	label: 'Camera',
	tone: 'cam',
	level: '',
	...over,
	steps: (
		[
			['video', 'video', 'Watch the video'],
			['guide', 'guide', 'Read our camera guide'],
			['shadow', 'shadow', 'Shadow someone on the camera'],
			['beside', 'beside', 'Run the camera with someone beside you'],
			['alone', 'alone', 'Run the camera on your own']
		] as const
	).map(([id, kind, title]) => {
		const d = done[id];
		const at = typeof d === 'string' ? d : d?.at;
		return {
			id,
			kind,
			title,
			mark: at
				? { doneAt: `${at}T12:00:00.000Z`, sunday: typeof d === 'object' ? d.sunday : null }
				: null
		};
	})
});
const read = { video: '2026-12-01', guide: '2026-12-06' };
const day = (person: string, date: string, job = 'camera'): DayOn => ({ person, date, job });

describe('learnersNow', () => {
	it('puts somebody whose next step is a leader sign-off first, longest wait first', () => {
		const rows = learnersNow(
			[
				{ person: 'Alex', paths: [path({}, { video: '2026-11-01' })] },
				{ person: 'Pat', paths: [path({}, { video: '2026-12-20', guide: '2026-12-21' })] },
				{ person: 'Sam', paths: [path({}, read)] }
			],
			[],
			TODAY
		);
		expect(rows.map((r) => [r.person, r.ready])).toEqual([
			['Sam', true],
			['Pat', true],
			['Alex', false]
		]);
		expect(rows[0]).toMatchObject({
			step: 'shadow',
			title: 'Shadow someone on the camera',
			at: 3,
			done: 2,
			total: 5,
			since: '2026-12-06'
		});
	});

	it('leaves out a trained job, a finished path and a job nobody has started', () => {
		const all = {
			...read,
			shadow: '2026-12-06',
			beside: '2026-12-13',
			alone: '2026-12-20'
		};
		expect(
			learnersNow(
				[
					{ person: 'Sam', paths: [path({ level: 'Trained' }, { video: '2026-12-01' })] },
					{ person: 'Pat', paths: [path({ level: 'Training' }, all)] },
					{ person: 'Jordan', paths: [path({ level: 'Not trained' }), path({ level: '' })] }
				],
				[],
				TODAY
			)
		).toEqual([]);
	});

	it('keeps somebody marked as learning with no step yet, never ready and with no date', () => {
		const [row] = learnersNow(
			[{ person: 'Sam', paths: [path({ level: 'Training' })] }],
			[],
			TODAY
		);
		expect(row).toMatchObject({ ready: false, since: '', at: 1, done: 0, level: 'Training' });
	});

	it('puts people with no date after the ones it can count', () => {
		const rows = learnersNow(
			[
				{ person: 'Alex', paths: [path({ level: 'Training' })] },
				{ person: 'Sam', paths: [path({}, { video: '2026-12-30' })] }
			],
			[],
			TODAY
		);
		expect(rows.map((r) => r.person)).toEqual(['Sam', 'Alex']);
	});
});

describe('a day on the job', () => {
	const one = (days: DayOn[], done: Done = read) =>
		learnersNow([{ person: 'Sam', paths: [path({}, done)] }], days, TODAY)[0];

	it('is the last one behind them on that job, or in the learning place', () => {
		expect(one([day('Sam', '2026-12-13'), day('Sam', '2026-12-27')]).been).toBe('2026-12-27');
		expect(one([day('Sam', '2026-12-27', '')]).been).toBe('2026-12-27');
		// Another job, and somebody else's day, say nothing about this one.
		expect(one([day('Sam', '2026-12-27', 'sound'), day('Pat', '2026-12-27')]).been).toBe('');
	});

	it('counts today, and knows the next one', () => {
		const row = one([day('Sam', TODAY), day('Sam', '2027-01-10'), day('Sam', '2027-01-17')]);
		expect(row).toMatchObject({ been: TODAY, coming: '2027-01-10' });
	});

	it('is a new one each time: a Sunday already signed off never counts twice', () => {
		const done = { ...read, shadow: { at: '2026-12-28', sunday: '2026-12-27' } };
		expect(one([day('Sam', '2026-12-27')], done)).toMatchObject({
			step: 'beside',
			signed: '2026-12-27',
			been: ''
		});
		expect(one([day('Sam', '2026-12-27'), day('Sam', TODAY)], done).been).toBe(TODAY);
	});

	it('puts the ones a leader can sign off now before the ones still waiting for a day', () => {
		const rows = learnersNow(
			[
				{ person: 'Alex', paths: [path({}, { video: '2026-10-01', guide: '2026-10-02' })] },
				{ person: 'Sam', paths: [path({}, read)] }
			],
			[day('Sam', '2026-12-27')],
			TODAY
		);
		expect(rows.map((r) => r.person)).toEqual(['Sam', 'Alex']);
	});
});

describe('the words', () => {
	it('says how long in the biggest unit that is still true', () => {
		expect(howLong('', TODAY)).toBe('');
		expect(howLong('2027-01-02', TODAY)).toBe('today');
		expect(howLong('2027-01-01', TODAY)).toBe('1 day');
		expect(howLong('2026-12-20', TODAY)).toBe('13 days');
		expect(howLong('2026-12-19', TODAY)).toBe('2 weeks');
		expect(howLong('2026-10-01', TODAY)).toBe('3 months');
		// A clock that is ahead says nothing, never "-1 days".
		expect(howLong('2027-01-04', TODAY)).toBe('');
	});

	it('reads as a sentence on each list', () => {
		expect(readyWords({ since: '2026-12-19' }, TODAY)).toBe('Waiting 2 weeks');
		expect(readyWords({ since: TODAY }, TODAY)).toBe('Ready today');
		expect(onStepWords({ since: '2026-12-31' }, TODAY)).toBe('2 days on this step');
		expect(onStepWords({ since: TODAY }, TODAY)).toBe('New on this step');
		expect(onStepWords({ since: '' }, TODAY)).toBe('');
	});

	it('says what the hub knows about their day on the job', () => {
		const l = { label: 'Camera', been: '', coming: '' };
		expect(sundayWords({ ...l, been: '2026-12-27' })).toBe('On Camera Sun, Dec 27');
		expect(sundayWords({ ...l, coming: '2027-01-10' })).toBe('Next on Camera Sun, Jan 10');
		expect(sundayWords(l)).toBe('No day on Camera yet');
	});
});

describe('busiestJob', () => {
	it('opens the board where somebody is ready, then where most are learning', () => {
		const jobs = ['camera', 'sound', 'pro', 'stream'];
		expect(busiestJob([], jobs)).toBe('camera');
		const on = (job: PathNow['job'], done: Done) => path({ job }, done);
		const learners = learnersNow(
			[
				{ person: 'Sam', paths: [on('sound', read)] },
				{ person: 'Pat', paths: [on('pro', { video: '2026-12-01' })] },
				{ person: 'Alex', paths: [on('pro', { video: '2026-12-01' })] }
			],
			[],
			TODAY
		);
		expect(busiestJob(learners, jobs)).toBe('sound');
		expect(
			busiestJob(
				learners.filter((l) => !l.ready),
				jobs
			)
		).toBe('pro');
	});
});
