import { describe, expect, it } from 'vitest';
import {
	CONSENT_SENTENCE_DEFAULTS,
	SENTENCE_MAX,
	mergeConsentSentences,
	stillToAdd,
	stillToAddText,
	validateConsentSentences
} from './minor-words.js';

const all = {
	guardianName: true,
	guardianPhoneOrEmail: true,
	website: true,
	social: true
} as const;

describe('stillToAdd', () => {
	it('is empty when nothing is missing', () => {
		expect(stillToAdd({ ...all })).toEqual([]);
		expect(stillToAddText([])).toBe('');
	});

	it('names the brief example: guardian phone or email, website consent', () => {
		const gaps = stillToAdd({ ...all, guardianPhoneOrEmail: false, website: null });
		expect(stillToAddText(gaps)).toBe(
			'Still to add: guardian phone or email; website consent not recorded'
		);
		expect(gaps.map((g) => g.fieldId)).toEqual(['g-phone', 'c-web']);
	});

	it('counts "Not agreed" as recorded, and leaves team and sharing out', () => {
		expect(stillToAdd({ ...all, website: false, social: false })).toEqual([]);
	});

	it('lists everything in the order it is fixed', () => {
		expect(
			stillToAdd({
				guardianName: false,
				guardianPhoneOrEmail: false,
				website: null,
				social: null
			}).map((g) => g.key)
		).toEqual(['guardian-name', 'guardian-contact', 'website-consent', 'social-consent']);
	});

	it('only ever carries field words, never a value (it is never given one)', () => {
		const line = stillToAddText(
			stillToAdd({ guardianName: false, guardianPhoneOrEmail: false, website: null, social: null })
		);
		expect(line).not.toMatch(/[@\d]/);
	});
});

describe('consent sentences', () => {
	it('has a plain default for each switch, none of them worded as church policy', () => {
		for (const s of Object.values(CONSENT_SENTENCE_DEFAULTS)) {
			expect(s.length).toBeGreaterThan(20);
			expect(s.length).toBeLessThanOrEqual(SENTENCE_MAX);
			expect(s).not.toMatch(/policy|must|should|required/i);
			expect(s).not.toContain('—');
		}
	});

	it('merges a published document over the defaults field by field', () => {
		const m = mergeConsentSentences({ website: '  Our own words.  ', social: '', team: 7 });
		expect(m.website).toBe('Our own words.');
		expect(m.social).toBe(CONSENT_SENTENCE_DEFAULTS.social);
		expect(m.team).toBe(CONSENT_SENTENCE_DEFAULTS.team);
		expect(m.sharing).toBe(CONSENT_SENTENCE_DEFAULTS.sharing);
	});

	it('falls back for too-long text and for junk meta', () => {
		expect(mergeConsentSentences({ website: 'x'.repeat(SENTENCE_MAX + 1) }).website).toBe(
			CONSENT_SENTENCE_DEFAULTS.website
		);
		expect(mergeConsentSentences(null)).toEqual(CONSENT_SENTENCE_DEFAULTS);
		expect(mergeConsentSentences([1, 2])).toEqual(CONSENT_SENTENCE_DEFAULTS);
	});
});

describe('validateConsentSentences', () => {
	const ok = { team: 'a', website: 'b', social: 'c', sharing: 'd' };
	it('accepts four trimmed sentences', () => {
		const r = validateConsentSentences({ ...ok, team: '  Plain.  ' });
		expect(r.ok && r.sentences.team).toBe('Plain.');
	});
	it('names the field of a blank or too-long sentence', () => {
		const r = validateConsentSentences({
			...ok,
			social: ' ',
			sharing: 'x'.repeat(SENTENCE_MAX + 1)
		});
		expect(!r.ok && r.problems.map((p) => p.field)).toEqual(['social', 'sharing']);
	});
});
