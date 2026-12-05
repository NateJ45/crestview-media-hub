// Voice rooms, the browser's pure helpers (src/lib/voice.ts).
import { describe, expect, it } from 'vitest';
import {
	DEFAULT_DEVICE_PREFS,
	SPOKE_WINDOW_MS,
	STAGE_TILES,
	callChanges,
	keyLabel,
	pushToTalkByDefault,
	qualityWord,
	readDevicePrefs,
	rms,
	speakingThreshold,
	stageSplit,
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

describe('stageSplit', () => {
	const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));
	it('is all tiles while the call is small', () => {
		const r = stageSplit(many(STAGE_TILES), {}, 0);
		expect(r.stage).toBe(false);
		expect(r.speaking).toHaveLength(STAGE_TILES);
		expect(r.listening).toEqual([]);
	});
	it('past the limit puts recent speakers on top and everyone else listening', () => {
		const r = stageSplit(many(12), { p3: 10_000, p7: 1_000 }, 10_500);
		expect(r.stage).toBe(true);
		expect(r.speaking.map((p) => p.id)).toEqual(['p3']); // p7 spoke too long ago
		expect(r.listening).toHaveLength(11);
		expect(r.listening.some((p) => p.id === 'p3')).toBe(false);
	});
	it('nobody speaking leaves the Speaking row empty', () => {
		expect(stageSplit(many(9), {}, SPOKE_WINDOW_MS * 2).speaking).toEqual([]);
	});
});
