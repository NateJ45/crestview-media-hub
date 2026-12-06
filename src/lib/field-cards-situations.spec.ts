// Field card technique sections (docs/SHOOT-DAY-PLAN.md part 5): one entry per tricky situation,
// Photo and Video worded apart, old published cards given the defaults, edits checked.
import { describe, expect, it } from 'vitest';
import {
	FIELD_CARD_JOBS,
	cleanFieldCard,
	defaultFieldCard,
	readFieldCard,
	readyCard,
	validateFieldCard
} from './field-cards';
import { SITUATION_KEYS } from './shot-list';

describe('technique for tricky situations', () => {
	it('every built-in card has one entry per situation key, in order, valid and filled', () => {
		for (const job of FIELD_CARD_JOBS) {
			const card = defaultFieldCard(job);
			expect(
				card.situations.map((s) => s.id),
				job
			).toEqual(SITUATION_KEYS);
			for (const s of card.situations) {
				expect(s.settings, `${job} ${s.id}`).toBeTruthy();
				expect(s.tips, `${job} ${s.id}`).toBeTruthy();
			}
			expect(validateFieldCard(job, card).ok, job).toBe(true);
		}
	});

	it('words photo and video separately', () => {
		const p = defaultFieldCard('photo').situations.find((s) => s.id === 'candlelight')!;
		const v = defaultFieldCard('video').situations.find((s) => s.id === 'candlelight')!;
		expect(p.settings).not.toBe(v.settings);
		expect(v.settings).toMatch(/1\/60/);
	});

	it('gives an old published card, saved before situations, the built-in ones', () => {
		const { situations: _gone, ...old } = defaultFieldCard('photo');
		const card = readFieldCard('photo', old)!;
		expect(card.situations).toEqual(defaultFieldCard('photo').situations);
	});

	it('keeps an edited situation, fills a missing key and drops unknown ones', () => {
		const base = defaultFieldCard('video');
		const raw = {
			...base,
			situations: [
				{ id: 'food', settings: '  Shutter:   1/60 \n\n', tips: 'Hold ten seconds.' },
				{ id: 'not-a-key', settings: 'x', tips: 'y' }
			]
		};
		const card = cleanFieldCard('video', raw);
		expect(card.situations.map((s) => s.id)).toEqual(SITUATION_KEYS);
		expect(card.situations.find((s) => s.id === 'food')).toMatchObject({
			settings: 'Shutter: 1/60',
			tips: 'Hold ten seconds.'
		});
		const stage = card.situations.find((s) => s.id === 'stage')!;
		expect(stage.tips).toBe(base.situations.find((s) => s.id === 'stage')!.tips);
	});

	it('refuses a situation left blank, naming it', () => {
		const card = defaultFieldCard('photo');
		card.situations = card.situations.map((s) => (s.id === 'food' ? { ...s, tips: '' } : s));
		const r = validateFieldCard('photo', card);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.problems.situations?.food?.tips).toBeTruthy();
	});

	it('hands a reader settings split at the first colon, tips as lines, camera words filled', () => {
		const ready = readyCard(defaultFieldCard('photo'));
		const low = ready.situations.find((s) => s.key === 'low-light')!;
		expect(low.settings[0]).toEqual({ set: 'Shutter', to: '1/125' });
		expect(low.tips.length).toBeGreaterThan(2);
		const stage = ready.situations.find((s) => s.key === 'stage')!;
		expect(stage.tips.join(' ')).not.toMatch(/\{\w+\}/);
		expect(stage.tips.join(' ')).toMatch(/big dial on the back/);
	});

	it('keeps the card Being checked until a leader ticks it', () => {
		expect(readyCard(defaultFieldCard('photo')).checked).toBe(false);
		expect(readyCard(defaultFieldCard('photo')).situations).toHaveLength(SITUATION_KEYS.length);
	});

	it('writes no em-dashes in the words people read', () => {
		for (const job of FIELD_CARD_JOBS)
			for (const s of defaultFieldCard(job).situations)
				expect(`${s.settings} ${s.tips}`, `${job} ${s.id}`).not.toContain('—');
	});
});
