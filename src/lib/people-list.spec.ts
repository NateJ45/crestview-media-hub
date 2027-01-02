// The People page's words about somebody (people-list.ts): what they can do in one line, whether a
// leader still has to say, and which teams a tag may name.
import { afterEach, describe, expect, it } from 'vitest';
import { setTeamNames } from '#lib/team-names.js';
import { jobLine, leaderTags, needsJobs } from './people-list.js';

const job = (label: string, level: 'trained' | 'training') => ({ label, level });

afterEach(() => setTeamNames(null));

describe('what somebody can do, in one line', () => {
	it('says what they are trained on first, then what they are learning', () => {
		expect(
			jobLine([job('Sound', 'trained'), job('Lights', 'training'), job('Stream', 'trained')])
		).toBe('Sound, Stream · learning Lights');
	});

	it('begins with a capital either way, and is empty with no jobs', () => {
		expect(jobLine([job('Camera', 'training')])).toBe('Learning Camera');
		expect(jobLine([])).toBe('');
	});
});

describe('whether a leader still has to say', () => {
	const who = (teams: string[], jobs: unknown[] = []) =>
		needsJobs({ teams, jobs } as unknown as Parameters<typeof needsJobs>[0]);

	it('is only about a team whose jobs are on this page', () => {
		expect(who(['av'])).toBe(true);
		expect(who(['worship', 'creative'])).toBe(true);
		// The band keeps its own parts and Youth has none: an empty list says nothing about them.
		expect(who(['worship'])).toBe(false);
		expect(who(['youth'])).toBe(false);
		expect(who([])).toBe(false);
		expect(who(['av'], [job('Sound', 'training')])).toBe(false);
	});
});

describe('who leads', () => {
	it('names every team they lead, and never Youth: it could hint at age', () => {
		expect(leaderTags(['av', 'worship'])).toEqual(['AV leader', 'Worship leader']);
		expect(leaderTags(['youth', 'creative'])).toEqual(['Creative leader']);
		expect(leaderTags(['youth'])).toEqual([]);
	});
});
