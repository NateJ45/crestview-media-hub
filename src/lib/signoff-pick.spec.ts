import { describe, expect, it } from 'vitest';
import { pickWords, signOffHref, signOffPicks, type PickJob } from './signoff-pick.js';

const job = (over: Partial<PickJob>): PickJob => ({
	job: 'sound',
	label: 'Sound',
	level: '',
	done: 0,
	total: 5,
	waiting: false,
	...over
});

describe('signOffPicks', () => {
	it('lists people learning a job and leaves out Trained and not started', () => {
		const picks = signOffPicks([
			{ rota: 'Sam', jobs: [job({ level: 'Training', done: 2 })] },
			{ rota: 'Pat', jobs: [job({ level: 'Trained', done: 5, waiting: true })] },
			{ rota: 'Jordan', jobs: [job({ level: '' })] }
		]);
		expect(picks.map((p) => p.person)).toEqual(['Sam']);
		expect(picks[0].ready).toBe(false);
	});

	it('puts someone whose next step is a leader sign-off first', () => {
		const picks = signOffPicks([
			{ rota: 'Alex', jobs: [job({ level: 'Training', done: 1 })] },
			{ rota: 'Sam', jobs: [job({ level: 'Training', done: 3, waiting: true })] }
		]);
		expect(picks.map((p) => [p.person, p.ready])).toEqual([
			['Sam', true],
			['Alex', false]
		]);
	});

	it('counts a started path as ready even before the Training tab says Training', () => {
		const picks = signOffPicks([{ rota: 'Sam', jobs: [job({ done: 1, waiting: true })] }]);
		expect(picks).toHaveLength(1);
		expect(picks[0].ready).toBe(true);
	});

	it('does not call a path nobody has started ready', () => {
		// `waiting` is true whenever the next step is a leader's, even with nothing ticked.
		expect(signOffPicks([{ rota: 'Sam', jobs: [job({ waiting: true })] }])).toEqual([]);
	});

	it('gives one row per job, in name then job order', () => {
		const picks = signOffPicks([
			{
				rota: 'Sam',
				jobs: [
					job({ job: 'stream', label: 'Stream', level: 'Training' }),
					job({ job: 'cam', label: 'Camera', level: 'Training' })
				]
			}
		]);
		expect(picks.map((p) => p.label)).toEqual(['Camera', 'Stream']);
	});

	it('links to the Learning tab with the job in view, names encoded', () => {
		expect(signOffHref('Sam E', 'pp')).toBe('/admin/people/Sam%20E?tab=learning&job=pp');
	});

	it('words the muted line', () => {
		expect(pickWords({ label: 'Sound', done: 2, total: 5 })).toBe('Sound · 2 of 5 steps');
		expect(pickWords({ label: 'Sound', done: 0, total: 0 })).toBe('Sound');
	});
});
