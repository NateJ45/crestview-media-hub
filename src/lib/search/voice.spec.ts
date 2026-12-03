// "Speak a search": off unless exactly on, the words for each problem, the heard line.
import { describe, expect, it } from 'vitest';
import { heardText, isVoiceOn, VOICE_WORDS, voiceProblem } from './voice';

describe('isVoiceOn', () => {
	it('is off by default: missing, blank or anything but "on"', () => {
		expect(isVoiceOn(undefined)).toBe(false);
		expect(isVoiceOn(null)).toBe(false);
		expect(isVoiceOn('')).toBe(false);
		expect(isVoiceOn('off')).toBe(false);
		expect(isVoiceOn('yes')).toBe(false);
		expect(isVoiceOn('ON')).toBe(false);
		expect(isVoiceOn('on')).toBe(true);
	});
});

describe('VOICE_WORDS', () => {
	it('says where the sound goes and that the hub keeps nothing', () => {
		expect(VOICE_WORDS.says).toMatch(/Google/);
		expect(VOICE_WORDS.says).toMatch(/never records or keeps/);
		expect(VOICE_WORDS.says).not.toMatch(/\u2014/);
	});
});

describe('voiceProblem', () => {
	it('words a blocked microphone and silence calmly; a stop says nothing', () => {
		expect(voiceProblem('not-allowed')).toMatch(/blocked/);
		expect(voiceProblem('no-speech')).toMatch(/Nothing was heard/);
		expect(voiceProblem('aborted')).toBe('');
		expect(voiceProblem('something-new')).toMatch(/type instead/);
	});
});

describe('heardText', () => {
	it('joins and trims what was heard, capped at 200 characters', () => {
		expect(heardText([' no ', 'sound  in the', 'room '])).toBe('no sound in the room');
		expect(heardText(['a'.repeat(300)])).toHaveLength(200);
	});
});
