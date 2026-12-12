// The typing indicator's words and timing (src/lib/chat-typing.ts).
import { describe, expect, it } from 'vitest';
import {
	TYPING_CLEAR_MS,
	TYPING_HOLD_MS,
	TYPING_SEND_MS,
	shouldSendTyping,
	stillTyping,
	typingFrame,
	typingWords
} from './chat-typing';

describe('typingWords', () => {
	it('names one, two and three people', () => {
		expect(typingWords(['Sam'])).toBe('Sam is typing');
		expect(typingWords(['Sam', 'Pat'])).toBe('Sam and Pat are typing');
		expect(typingWords(['Sam', 'Pat', 'Jordan'])).toBe('Sam, Pat and Jordan are typing');
	});
	it('names nobody from four people, and nothing when nobody types', () => {
		expect(typingWords(['Sam', 'Pat', 'Jordan', 'Alex'])).toBe('Several people are typing');
		expect(typingWords([])).toBe('');
		expect(typingWords([' '])).toBe('');
	});
});

describe('timing', () => {
	it('sends at most every five seconds, and clears eight seconds after the last key', () => {
		expect(TYPING_SEND_MS).toBe(5_000);
		expect(TYPING_CLEAR_MS).toBe(8_000);
		expect(shouldSendTyping(null, 1_000)).toBe(true);
		expect(shouldSendTyping(1_000, 5_999)).toBe(false);
		expect(shouldSendTyping(1_000, 6_000)).toBe(true);
	});
	it('counts a moment as fresh for a little over the clear time, and never from the future', () => {
		const now = new Date('2026-12-11T12:00:30.000Z');
		expect(TYPING_HOLD_MS).toBeGreaterThan(TYPING_CLEAR_MS);
		expect(stillTyping('2026-12-11T12:00:25.000Z', now)).toBe(true);
		expect(stillTyping('2026-12-11T12:00:19.000Z', now)).toBe(false);
		expect(stillTyping('2026-12-11T12:05:00.000Z', now)).toBe(false);
		expect(stillTyping(null, now)).toBe(false);
	});
});

describe('the frame a screen sends', () => {
	it('is a room id and nothing else', () => {
		expect(JSON.parse(typingFrame('team:av'))).toEqual({ type: 'typing', room: 'team:av' });
	});
});
