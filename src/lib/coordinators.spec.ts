import { describe, expect, it } from 'vitest';
import { splitCoordinators } from './coordinators';

describe('splitCoordinators', () => {
	it('gives one name per coordinator, the last one after "and" included', () => {
		expect(splitCoordinators('Nathan, Josh and Leslie')).toEqual(['Nathan', 'Josh', 'Leslie']);
	});
	it('reads "&", semicolons, new lines and an Oxford comma', () => {
		expect(splitCoordinators('Nathan & Josh')).toEqual(['Nathan', 'Josh']);
		expect(splitCoordinators('Nathan; Josh\nLeslie')).toEqual(['Nathan', 'Josh', 'Leslie']);
		expect(splitCoordinators('Nathan, Josh, and Leslie')).toEqual(['Nathan', 'Josh', 'Leslie']);
	});
	it('splits only on the whole word "and"', () => {
		expect(splitCoordinators('Andy, Sandra and Leslie')).toEqual(['Andy', 'Sandra', 'Leslie']);
	});
	it('is empty for a blank cell', () => {
		expect(splitCoordinators('')).toEqual([]);
		expect(splitCoordinators(undefined)).toEqual([]);
	});
});
