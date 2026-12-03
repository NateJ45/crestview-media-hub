import { describe, expect, it } from 'vitest';
import type { PushMode } from './push-rules.js';
import {
	SWITCH_KEYS,
	SWITCH_TAGS,
	SWITCH_WORDS,
	consequenceFor,
	pushConfirm,
	searchToastWords
} from './switch-words.js';

const PUSH_MODES: PushMode[] = ['off', 'test', 'on'];

describe('switch words', () => {
	it('every switch has a tag and both consequence sentences', () => {
		for (const k of SWITCH_KEYS) {
			const w = SWITCH_WORDS[k];
			expect(SWITCH_TAGS).toContain(w.tag);
			expect(w.whenOn.length).toBeGreaterThan(20);
			expect(w.whenOff.length).toBeGreaterThan(20);
			expect(w.whenOn).toMatch(/^If you turn this off:/);
			expect(w.whenOff).toMatch(/^If you turn this on:/);
		}
	});
	it('picks the sentence by state', () => {
		expect(consequenceFor('here', true)).toBe(SWITCH_WORDS.here.whenOn);
		expect(consequenceFor('here', false)).toBe(SWITCH_WORDS.here.whenOff);
	});
	it('uses no em-dash and never the word coordinator', () => {
		const all = JSON.stringify([SWITCH_WORDS, ...PUSH_MODES.map(pushConfirm)]);
		expect(all).not.toContain('\u2014');
		expect(all.toLowerCase()).not.toContain('coordinator');
	});
	it('words a confirm for every phone mode, with a verb on the button', () => {
		for (const m of PUSH_MODES) {
			const c = pushConfirm(m);
			expect(c.title).toBeTruthy();
			expect(c.body).toBeTruthy();
			expect(c.confirmLabel).toBeTruthy();
		}
		expect(pushConfirm('on').body).toContain('Settings');
	});
	it('names the switch in the toast', () => {
		expect(searchToastWords('Search by meaning', true)).toBe('Search by meaning: switched on.');
		expect(searchToastWords('Search by meaning', false)).toBe('Search by meaning: switched off.');
	});
});
