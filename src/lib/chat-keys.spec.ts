// Keyboard mode's matching (src/lib/chat-keys.ts): arrow keys in a list and F6 between parts.
import { describe, expect, it } from 'vitest';
import { REGIONS, nextRegion, stepIndex } from './chat-keys';

describe('stepIndex', () => {
	it('moves a row at a time and stops at the ends', () => {
		expect(stepIndex(1, 4, 'ArrowDown')).toBe(2);
		expect(stepIndex(3, 4, 'ArrowDown')).toBe(3);
		expect(stepIndex(0, 4, 'ArrowUp')).toBe(0);
		expect(stepIndex(2, 4, 'ArrowUp')).toBe(1);
	});
	it('Home and End jump to the ends, and an empty list has nowhere to go', () => {
		expect(stepIndex(2, 4, 'Home')).toBe(0);
		expect(stepIndex(1, 4, 'End')).toBe(3);
		expect(stepIndex(0, 0, 'ArrowDown')).toBe(-1);
	});
});

describe('nextRegion (F6)', () => {
	it('goes room list, messages, message bar, people and round again', () => {
		expect(REGIONS).toEqual(['rail', 'messages', 'composer', 'members']);
		const all = [...REGIONS];
		expect(nextRegion('rail', 1, all)).toBe('messages');
		expect(nextRegion('composer', 1, all)).toBe('members');
		expect(nextRegion('members', 1, all)).toBe('rail');
	});
	it('Shift+F6 goes back, round the other way', () => {
		const all = [...REGIONS];
		expect(nextRegion('messages', -1, all)).toBe('rail');
		expect(nextRegion('rail', -1, all)).toBe('members');
	});
	it('skips a part that is not on screen (people closed, a phone with no room list)', () => {
		expect(nextRegion('composer', 1, ['rail', 'messages', 'composer'])).toBe('rail');
		expect(nextRegion('rail', 1, ['messages', 'composer'])).toBe('messages');
	});
	it('starts at the first (or last going back) from outside every part, and ends at null with none', () => {
		expect(nextRegion(null, 1, [...REGIONS])).toBe('rail');
		expect(nextRegion(null, -1, [...REGIONS])).toBe('members');
		expect(nextRegion('rail', 1, [])).toBeNull();
	});
});
