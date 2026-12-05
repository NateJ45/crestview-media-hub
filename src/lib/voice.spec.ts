// Voice rooms, the browser's pure helpers (src/lib/voice.ts).
import { describe, expect, it } from 'vitest';
import {
	DEFAULT_DEVICE_PREFS,
	callChanges,
	keyLabel,
	pushToTalkByDefault,
	qualityWord,
	readDevicePrefs,
	rms,
	speakingThreshold,
	typingIn,
	usesPushToTalk
} from './voice';

describe('push to talk', () => {
	it('is the default in Sunday crew rooms only, and open mic is the person’s choice there', () => {
		expect(pushToTalkByDefault('sunday:2026-12-06:traditional')).toBe(true);
		expect(pushToTalkByDefault('team:av')).toBe(false);
		expect(pushToTalkByDefault('leaders')).toBe(false);
		expect(usesPushToTalk('sunday:2026-12-06:traditional', true)).toBe(false);
		expect(usesPushToTalk('team:av', false)).toBe(false);
	});
});

describe('qualityWord', () => {
	it('turns stats into a word', () => {
		expect(qualityWord(null, null)).toBe('Connecting');
		expect(qualityWord(0.05, 0)).toBe('Good');
		expect(qualityWord(0.25, 0)).toBe('Fair');
		expect(qualityWord(0.05, 0.1)).toBe('Weak');
	});
});

describe('levels', () => {
	it('measures silence as zero and a loud frame above the line', () => {
		expect(rms(new Uint8Array(64).fill(128))).toBe(0);
		const loud = Uint8Array.from({ length: 64 }, (_, i) => (i % 2 ? 200 : 56));
		expect(rms(loud)).toBeGreaterThan(speakingThreshold(50));
		expect(speakingThreshold(100)).toBeLessThan(speakingThreshold(0));
	});
});

describe('typingIn', () => {
	it('knows text fields from buttons', () => {
		const el = (tagName: string, extra: Record<string, unknown> = {}) =>
			({ tagName, ...extra }) as unknown as Element;
		expect(typingIn(el('TEXTAREA'))).toBe(true);
		expect(typingIn(el('INPUT', { type: 'text' }))).toBe(true);
		expect(typingIn(el('INPUT', { type: 'checkbox' }))).toBe(false);
		expect(typingIn(el('DIV', { isContentEditable: true }))).toBe(true);
		expect(typingIn(el('BUTTON'))).toBe(false);
		expect(typingIn(null)).toBe(false);
	});
});

describe('callChanges', () => {
	it('asks for newcomers, never me, and drops leavers', () => {
		const have = new Map([['aaaa', '1']]);
		const people = [
			{ id: 'me01', name: 'Sam', muted: false, me: true },
			{ id: 'bbbb', name: 'Pat', muted: false, me: false }
		];
		expect(callChanges(people, have)).toEqual({ want: ['bbbb'], gone: [{ id: 'aaaa', mid: '1' }] });
	});
});

describe('device prefs', () => {
	it('fall back field by field', () => {
		expect(readDevicePrefs(null)).toEqual(DEFAULT_DEVICE_PREFS);
		expect(readDevicePrefs('not json')).toEqual(DEFAULT_DEVICE_PREFS);
		expect(
			readDevicePrefs(JSON.stringify({ sensitivity: 240, key: 'KeyT', input: 'mic-1' }))
		).toEqual({ ...DEFAULT_DEVICE_PREFS, sensitivity: 100, key: 'KeyT', input: 'mic-1' });
		expect(readDevicePrefs(JSON.stringify({ key: 'bad key!' })).key).toBe('Space');
	});
	it('names keys plainly', () => {
		expect(keyLabel('Space')).toBe('Space');
		expect(keyLabel('KeyT')).toBe('T');
		expect(keyLabel('Digit5')).toBe('5');
	});
});
