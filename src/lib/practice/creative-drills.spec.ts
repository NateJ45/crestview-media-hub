// The six drills added on 2026-12-01: Dim room and Shoot or skip (Photo), Fix the cut and
// Recap clip (Video), On air? (Camera) and Fix or flag (all jobs). Logic and wording rules.
import { describe, expect, it } from 'vitest';
import {
	allGood,
	DIM_PER_ROUND,
	DIM_SCENES,
	dimRound,
	exposureOf,
	judge,
	oneAnswer,
	scoreShots,
	START
} from './dim-room';
import {
	clipWords,
	cutRound,
	CUTS_PER_ROUND,
	scoreCuts,
	TIMELINES,
	totalSecs
} from './fix-the-cut';
import { FLAG_BANK, FLAG_CHOICES, flagRound } from './fix-or-flag';
import { ON_AIR_BANK, onAirRound } from './on-air';
import { bankProblems, orderIsRight, orderStart, scorePicks, type PickQuestion } from './questions';
import { RECAP_BANK, RECAP_ORDER, recapRound } from './recap-clip';
import { SHOOT_BANK, shootRound } from './shoot-or-skip';

const banks = { SHOOT_BANK, RECAP_BANK, ON_AIR_BANK, FLAG_BANK };

describe('the question banks', () => {
	it.each(Object.entries(banks))('%s has no problems', (_, bank) => {
		expect(bankProblems(bank)).toEqual([]);
		expect(bank.length).toBeGreaterThanOrEqual(7);
	});
	it('every drawn frame has words for screen readers', () => {
		for (const q of [...SHOOT_BANK, ...RECAP_BANK]) {
			if (q.shot) expect(q.shot.alt.length, q.id).toBeGreaterThan(8);
			for (const o of q.options) if (o.shot) expect(o.shot.alt.length, q.id).toBeGreaterThan(8);
		}
	});
	it('never uses the words that blame', () => {
		const all = JSON.stringify([banks, TIMELINES, DIM_SCENES]);
		expect(all).not.toMatch(/\bfail|wrong answer|you lost|stupid/i);
	});
});

function checkRound(qs: PickQuestion[], n: number) {
	expect(qs).toHaveLength(n);
	expect(new Set(qs.map((q) => q.id)).size).toBe(n);
	for (const q of qs) {
		if (q.kind === 'choice') expect(q.options[q.answer]).toBeTruthy();
		else expect(orderIsRight(q.steps, q.start)).toBe(false);
	}
}

describe('rounds', () => {
	it('builds repeatable rounds of five', () => {
		for (const seed of [0, 1, 7, 99]) {
			checkRound(shootRound(seed), 5);
			checkRound(onAirRound(seed), 5);
			checkRound(flagRound(seed), 5);
			checkRound(recapRound(seed), 5);
		}
		expect(shootRound(3)).toEqual(shootRound(3));
	});
	it('moves the right answer about, except in Fix or flag', () => {
		const at = new Set(
			Array.from({ length: 20 }, (_, s) => shootRound(s)[0]).map(
				(q) => q.kind === 'choice' && q.answer
			)
		);
		expect(at.size).toBeGreaterThan(1);
		for (const q of flagRound(5)) {
			expect(q.kind === 'choice' && q.options.map((o) => o.text)).toEqual(
				FLAG_CHOICES.map((o) => o.text)
			);
		}
	});
	it('gives every Fix or flag choice at least one moment', () => {
		const used = new Set(FLAG_BANK.map((q) => q.answer));
		expect(used.size).toBe(FLAG_CHOICES.length);
	});
	it('puts one order question in every Recap clip round', () => {
		for (const seed of [0, 4, 8]) {
			const qs = recapRound(seed);
			expect(qs.filter((q) => q.kind === 'order')).toHaveLength(1);
		}
		expect(orderStart(RECAP_ORDER.steps, 1)).not.toEqual([...RECAP_ORDER.steps]);
	});
	it('marks On air? moments with a lamp', () => {
		for (const q of ON_AIR_BANK) expect(['live', 'next', 'off']).toContain(q.tally);
		expect(new Set(ON_AIR_BANK.map((q) => q.tally)).size).toBe(3);
	});
	it('scores first picks most', () => {
		expect(scorePicks([1, 1, 1])).toMatchObject({ score: 100, clean: true });
		expect(scorePicks([1, 2]).score).toBe(70);
	});
});

describe('Dim room', () => {
	it.each(DIM_SCENES)('can be got right: $id', (scene) => {
		const s = oneAnswer(scene);
		expect(s).not.toBeNull();
		expect(exposureOf(scene, s!)).toBe(0);
	});
	it.each(DIM_SCENES)('does not start right: $id', (scene) => {
		expect(allGood(judge(scene, START))).toBe(false);
	});
	it('says what went wrong in words', () => {
		const hands = DIM_SCENES.find((s) => s.id === 'hands')!;
		const slow = judge(hands, { shutter: 0, aperture: 0, iso: 1 });
		expect(slow.find((c) => c.id === 'movement')).toMatchObject({ ok: false, words: 'blurred' });
		const noisy = judge(hands, { shutter: 2, aperture: 0, iso: 4 });
		expect(noisy.find((c) => c.id === 'grain')).toMatchObject({ ok: false, words: 'heavy' });
		expect(noisy.find((c) => c.id === 'bright')?.words).toBe('a little bright');
		const rows = DIM_SCENES.find((s) => s.id === 'rows')!;
		expect(
			judge(rows, { shutter: 1, aperture: 0, iso: 1 }).find((c) => c.id === 'depth')
		).toMatchObject({
			ok: false,
			words: 'soft'
		});
	});
	it('has three different scenes a round, repeatably', () => {
		for (const seed of [0, 1, 2, 3, 4, 11]) {
			const r = dimRound(seed);
			expect(r).toHaveLength(DIM_PER_ROUND);
			expect(new Set(r.map((s) => s.id)).size).toBe(DIM_PER_ROUND);
		}
	});
	it('scores by shots taken', () => {
		expect(scoreShots([1, 1, 1])).toMatchObject({ score: 100, clean: true });
		expect(scoreShots([1, 2, 1]).score).toBe(87);
		expect(scoreShots([3, 3]).passed).toBe(false);
	});
});

describe('Fix the cut', () => {
	it.each(TIMELINES)('has one answer that is a clip: $id', (t) => {
		expect(t.clips.map((c) => c.id)).toContain(t.answer);
		expect(new Set(t.clips.map((c) => c.id)).size).toBe(t.clips.length);
		expect(t.explain.length).toBeGreaterThan(40);
		// A recap stays short: the drawn timeline is never a long film.
		expect(totalSecs(t)).toBeLessThanOrEqual(45);
	});
	it('writes every clip in words, captions included', () => {
		const t = TIMELINES.find((x) => x.id === 'no-captions')!;
		expect(clipWords(t.clips.find((c) => c.id === t.answer)!)).toMatch(/no captions/);
		expect(clipWords(t.clips[0])).not.toMatch(/captions/);
	});
	it('deals four different timelines a round', () => {
		const r = cutRound(6);
		expect(r).toHaveLength(CUTS_PER_ROUND);
		expect(new Set(r.map((t) => t.id)).size).toBe(CUTS_PER_ROUND);
	});
	it('pays most for finding it first', () => {
		expect(scoreCuts([1, 1])).toMatchObject({ score: 100, clean: true });
		expect(scoreCuts([1, 2]).score).toBe(75);
		expect(scoreCuts([3, 3]).passed).toBe(false);
	});
});
