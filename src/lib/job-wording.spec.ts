// Job wording, the pure part: the code defaults, merging a stored meta over them, checking what
// the form sent, and laying published words over a page's job cards. Placeholder words only.
import { describe, expect, it } from 'vitest';
import { defaultPage } from '#lib/content/pages/index.js';
import type { ControlRoomBlock } from '#lib/blocks/types.js';
import {
	JOB_FIELDS,
	JOB_FIELD_INFO,
	JOB_KEYS_ALL,
	applyJobWording,
	defaultJobWording,
	isJobKey,
	mergeJobWording,
	publishedJobFields,
	validateJobWording
} from './job-wording';

const mine = {
	text: 'You keep the sound clear for Sam and the band.',
	time: 'One service',
	when: 'Arrive early.',
	need: 'Nothing to start.',
	cta: 'Try Sound',
	why: 'Everyone hears.',
	learn: 'A few Sundays.',
	tips: 'Check the mics first.\nListen before you move a fader.'
};

describe('defaults', () => {
	it('has every field filled for every job', () => {
		for (const k of JOB_KEYS_ALL)
			for (const f of JOB_FIELDS) expect(defaultJobWording(k)[f], `${k}.${f}`).not.toBe('');
	});
	it('lists a label, hint and limit for each field, and every default fits its limit', () => {
		expect(JOB_FIELD_INFO.map((i) => i.key)).toEqual([...JOB_FIELDS]);
		for (const i of JOB_FIELD_INFO) {
			expect(i.label.length).toBeGreaterThan(0);
			expect(i.hint.length).toBeGreaterThan(0);
			expect(i.hint + i.label).not.toContain('—');
			for (const k of JOB_KEYS_ALL)
				expect(defaultJobWording(k)[i.key].length).toBeLessThanOrEqual(i.max);
		}
	});
	it('knows the six job keys', () => {
		expect(isJobKey('sound')).toBe(true);
		expect(isJobKey('drums')).toBe(false);
	});
});

describe('mergeJobWording', () => {
	it('is the defaults for nothing, junk or an empty object', () => {
		for (const m of [undefined, null, 'x', [], {}])
			expect(mergeJobWording('sound', m)).toEqual(defaultJobWording('sound'));
	});
	it('keeps valid fields and falls back field by field', () => {
		const w = mergeJobWording('sound', {
			...mine,
			time: '   ',
			when: 42,
			need: '<b>bold</b>',
			cta: 'x'.repeat(200),
			extra: 'ignored'
		});
		expect(w.text).toBe(mine.text);
		expect(w.why).toBe(mine.why);
		for (const f of ['time', 'when', 'need', 'cta'] as const)
			expect(w[f]).toBe(defaultJobWording('sound')[f]);
		expect(w).not.toHaveProperty('extra');
	});
	it('only reports the fields a document really says', () => {
		expect(publishedJobFields({ text: ' Hi  there ', time: '' })).toEqual({ text: 'Hi there' });
	});
});

describe('validateJobWording', () => {
	it('accepts good words, tidying spaces', () => {
		expect(validateJobWording({ ...mine, text: '  You  keep it   clear. ' })).toEqual({
			ok: true,
			wording: { ...mine, text: 'You keep it clear.' }
		});
	});
	it('puts a problem beside each empty, long or marked-up field', () => {
		const r = validateJobWording({
			...mine,
			text: '',
			cta: 'x'.repeat(81),
			need: 'Bring <script>alert(1)</script>'
		});
		expect(r.ok).toBe(false);
		if (r.ok) return;
		expect(r.problems.map((p) => p.field).sort()).toEqual(['cta', 'need', 'text']);
	});
	it('asks for every field when nothing is sent', () => {
		const r = validateJobWording(null);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.problems).toHaveLength(JOB_FIELDS.length);
	});
});

describe('applyJobWording', () => {
	const cards = (m: ReturnType<typeof defaultPage>) =>
		m.blocks.filter((b): b is ControlRoomBlock => b.type === 'controlRoom');

	it('lays published fields over every job card and leaves name, key and photo alone', () => {
		const base = defaultPage('av');
		expect(cards(base).length).toBeGreaterThan(0);
		const out = applyJobWording(base, { sound: { text: 'Sam keeps it clear.', cta: 'Go' } });
		for (const b of cards(out)) {
			const j = b.jobs.find((x) => x.key === 'sound');
			if (!j) continue;
			expect(j.text).toBe('Sam keeps it clear.');
			expect(j.cta).toBe('Go');
			const before = cards(base)
				.find((x) => x.id === b.id)!
				.jobs.find((x) => x.key === 'sound')!;
			expect(j.name).toBe(before.name);
			expect(j.photo).toBe(before.photo);
			expect(j.when).toBe(before.when);
		}
		expect(JSON.stringify(base)).toBe(JSON.stringify(defaultPage('av')));
	});
	it('returns the same page when nothing is published', () => {
		const base = defaultPage('av');
		expect(applyJobWording(base, {})).toBe(base);
	});
});
