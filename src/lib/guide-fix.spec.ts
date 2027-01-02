// "Suggest a fix" on a guide or a lesson: whose leaders it goes to, and the door to the words.
import { describe, expect, it } from 'vitest';
import { fixDoor, guideTeam } from './guide-fix';

describe('"Suggest a fix" on a guide or a lesson', () => {
	it('is for the worship leader on the worship shelf, for Creative only when every job is theirs', () => {
		expect(guideTeam([], 'worship')).toBe('worship');
		expect(guideTeam([])).toBe('av');
		expect(guideTeam(['pp'])).toBe('av');
		expect(guideTeam(['photo', 'video'])).toBe('creative');
		expect(guideTeam(['photo', 'sound'])).toBe('av');
	});

	it('gives the leader a door to the words, open for editing', () => {
		const note = { doing: 'Reading the guide "No picture"', path: '/wiki/no-picture' };
		expect(fixDoor(note)).toBe('/wiki/no-picture?edit=1');
		expect(fixDoor({ ...note, doing: 'Words on this screen' })).toBeNull();
		expect(fixDoor({ ...note, path: '' })).toBeNull();
	});
});
