import { describe, expect, it } from 'vitest';
import { readySteps } from './team-ready';
import { brushUpFor } from './content/brush-up';

describe('brushUpFor', () => {
	it('gives each role once, shortest first, and skips roles with no links', () => {
		const r = brushUpFor(['Camera', 'Camera', 'Lights']);
		expect(r.map((x) => x.role)).toEqual(['Camera']);
		const mins = r[0].links.map((l) => l.minutes);
		expect(mins).toEqual([...mins].sort((a, b) => a - b));
	});
});

const sound = { role: 'Sound', service: 'Traditional', time: '11:00', arrive: '10:15' };
const pp = { role: 'ProPresenter', service: 'Contemporary', time: '9:00', arrive: null };

describe('readySteps', () => {
	it('gives five steps, the first two always done', () => {
		const s = readySteps({ jobs: [sound] }, null, false);
		expect(s.map((x) => x.key)).toEqual(['rota', 'time', 'confirm', 'calendar', 'checklist']);
		expect(s.map((x) => x.done)).toEqual([true, true, false, false, false]);
	});

	it('marks the confirm step done only once they have said they will be there', () => {
		const before = readySteps({ jobs: [sound] }, null, false, false)[2];
		expect(before).toMatchObject({ key: 'confirm', done: false });
		const after = readySteps({ jobs: [sound] }, null, false, true)[2];
		expect(after).toMatchObject({ done: true, sub: "You've said you'll be there" });
	});

	it('words the times with arrive, one service after another', () => {
		const s = readySteps({ jobs: [sound, pp] }, null, false);
		expect(s[1].sub).toBe('Traditional 11:00 am, arrive 10:15; Contemporary 9:00 am');
	});

	it('counts checklist ticks and marks it done only when all are ticked', () => {
		expect(
			readySteps({ jobs: [sound] }, { checklistSteps: 8, checklistDone: 3 }, true)[4]
		).toMatchObject({
			sub: '3 of 8 steps for Sound',
			done: false
		});
		expect(
			readySteps({ jobs: [sound] }, { checklistSteps: 8, checklistDone: 8 }, true)[4].done
		).toBe(true);
	});

	it('says when a role has no checklist yet, and never counts that as done', () => {
		const s = readySteps({ jobs: [sound, { ...sound, service: 'Contemporary' }] }, null, true);
		expect(s[4]).toMatchObject({ sub: 'No checklist for Sound yet', done: false });
		expect(s[3].done).toBe(true);
	});
});
