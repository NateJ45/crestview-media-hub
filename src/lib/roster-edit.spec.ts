// The name the schedule gives a new person: the form says it before the save, and the save uses the
// same rule. Placeholder names only.
import { describe, expect, it } from 'vitest';
import { scheduleName } from './roster-edit.js';

describe('the name on the schedule', () => {
	it('is the first name while nobody has it', () => {
		expect(scheduleName('Robin Test', ['Sam', 'Pat'])).toBe('Robin');
		expect(scheduleName('  Robin  ', [])).toBe('Robin');
	});

	it('takes as much of the last name as tells two people apart', () => {
		expect(scheduleName('Robin Test', ['Robin'])).toBe('Robin T');
		expect(scheduleName('Robin Test', ['robin', 'ROBIN T'])).toBe('Robin Te');
		expect(scheduleName('Robin van der Berg', ['Robin'])).toBe('Robin B');
	});

	it('is empty when only another name would do', () => {
		expect(scheduleName('Robin', ['Robin'])).toBe('');
		expect(scheduleName('Robin T', ['Robin', 'Robin T'])).toBe('');
		expect(scheduleName('   ', [])).toBe('');
	});
});
