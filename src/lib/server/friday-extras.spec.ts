import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Service, Snapshot } from '../rota-types';
import { jobHolderLines, learningLine, namesIn } from './friday-extras';

const row = (over: Partial<Service>): Service => ({
	...(structuredClone(fixture) as unknown as Snapshot).services[0],
	date: '2027-03-07',
	special: false,
	standby: '',
	learning: '',
	...over,
	slots: {
		tradStream: '—',
		tradSound: 'Pat Q',
		tradPro: '',
		tradCamera: '',
		contSound: '',
		contPro: ''
	}
});

describe('Friday standby and learning words', () => {
	it('reads several names and treats a dash as nobody', () => {
		expect(namesIn('Sam, Pat')).toEqual(['sam', 'pat']);
		expect(namesIn('—')).toEqual([]);
	});
	it('pairs a learner with the job they are learning, by first name', () => {
		const line = learningLine(row({}), 'Sam', new Set(['sam|Sound']), null);
		expect(line).toContain('learning Sound with Pat');
		expect(line).not.toContain('Pat Q');
	});
	it('does not pair two learners', () => {
		const both = new Set(['sam|Sound', 'pat q|Sound']);
		expect(learningLine(row({}), 'Sam', both, null)).toContain('learning with the team');
	});
	it('adds the three lines for someone who has a job', () => {
		const lines = jobHolderLines(
			row({ standby: 'Sam', learning: 'Sam' }),
			'Sam',
			['Camera'],
			new Set(['sam|Camera']),
			null
		);
		expect(lines).toHaveLength(3);
	});
});
