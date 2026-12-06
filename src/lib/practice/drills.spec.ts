// Scoring for each practice drill, and that every drill can be finished cleanly.
import { describe, expect, it } from 'vitest';
import {
	DRILL_IDS,
	DRILLS,
	drillHref,
	drillsForPath,
	passed,
	resultWords,
	shuffled
} from './drills';
import { bandForOffset, bandForWord, CUE_TEXTS, CUE_WINDOW, scoreCue } from './on-cue';
import {
	checkFrame,
	clampFrame,
	idealFrame,
	PAIRS,
	SCENES,
	scoreRounds,
	frameScore
} from './frame-it';
import { controlName, deskWords, FAULTS, scoreFaults } from './find-fault';
import { inPlace, move, PATHS, scorePaths, startOrder } from './signal-path';
import { questionsFrom, scoreQuestions } from './which-first';

describe('the registry', () => {
	it('has the sixteen drills, each with words as a text alternative', () => {
		expect(DRILLS.map((d) => d.id)).toEqual([...DRILL_IDS]);
		for (const d of DRILLS) expect(d.words.length).toBeGreaterThan(40);
		expect(drillsForPath('sound').map((d) => d.id)).toContain('find-the-fault');
		expect(drillsForPath('sound').map((d) => d.id)).toContain('find-the-control');
		// Find the control is played on the sound desk trainer, Find it on a panel trainer; the rest on their own pages.
		expect(DRILLS.map(drillHref)).toEqual([
			'/my/learn/practice/on-cue',
			'/my/learn/practice/frame-it',
			'/my/learn/practice/find-the-fault',
			'/my/learn/practice/signal-path',
			'/my/learn/practice/which-first',
			'/my/learn/desk?mode=check',
			'/my/learn/practice/screens-on-cue',
			'/my/learn/practice/stream-check',
			'/my/learn/practice/dim-room',
			'/my/learn/practice/shoot-or-skip',
			'/my/learn/practice/fix-the-cut',
			'/my/learn/practice/recap-clip',
			'/my/learn/practice/on-air',
			'/my/learn/practice/fix-or-flag',
			'/my/learn/practice/trace-the-signal',
			'/my/learn/panels/atem-sdi-pro-iso?mode=find'
		]);
		// Every job has at least three drills of its own or shared.
		for (const job of ['sound', 'pro', 'stream', 'camera', 'photo', 'video'])
			expect(drillsForPath(job).length, job).toBeGreaterThanOrEqual(3);
	});
	it('never says failed', () => {
		for (const s of [0, 50, 70, 100])
			expect(JSON.stringify(resultWords(s, s === 100))).not.toMatch(/fail|lost|wrong/i);
		expect(passed(70)).toBe(true);
		expect(passed(69)).toBe(false);
	});
	it('shuffles the same way for the same seed', () => {
		expect(shuffled([1, 2, 3, 4], 9)).toEqual(shuffled([1, 2, 3, 4], 9));
	});
});

describe('On cue', () => {
	it('puts a press in a calm band', () => {
		expect(bandForOffset(-500)).toBe('ontime');
		expect(bandForOffset(-CUE_WINDOW.before - 1)).toBe('early');
		expect(bandForOffset(CUE_WINDOW.after + 1)).toBe('late');
		expect(bandForWord(5, 7)).toBe('ontime');
		expect(bandForWord(1, 7)).toBe('early');
	});
	it('scores on time fully, near misses by half, far misses nothing', () => {
		expect(scoreCue([-500, -500])).toMatchObject({ score: 100, clean: true, passed: true });
		expect(scoreCue([-500, 600]).score).toBe(75);
		expect(scoreCue([2000, 2000])).toMatchObject({ score: 0, passed: false });
		expect(scoreCue([]).score).toBe(0);
	});
	it('has texts of its own with lines', () => {
		for (const t of CUE_TEXTS) expect(t.lines.length).toBeGreaterThanOrEqual(5);
	});
});

describe('Frame it', () => {
	it.each(SCENES)('can be framed cleanly: $id', (scene) => {
		const checks = checkFrame(scene, idealFrame(scene));
		expect(checks.filter((c) => !c.ok)).toEqual([]);
		expect(frameScore(checks)).toBe(100);
	});
	it.each(SCENES)('does not start already right: $id', (scene) => {
		expect(frameScore(checkFrame(scene, clampFrame(scene.start)))).toBeLessThan(70);
	});
	it('says what is off in words', () => {
		const s = SCENES[0];
		const leaning = checkFrame(s, { ...idealFrame(s), tilt: 4 }).find((c) => c.id === 'level')!;
		expect(leaning).toMatchObject({ ok: false, words: 'leaning' });
	});
	it.each(PAIRS)('has one clearly better framing: $id', (p) => {
		const scene = SCENES.find((s) => s.id === p.scene)!;
		const score = (i: 0 | 1) => frameScore(checkFrame(scene, p.frames[i]));
		expect(score(p.better)).toBeGreaterThan(score(p.better === 0 ? 1 : 0));
	});
	it('averages the rounds', () => {
		expect(scoreRounds([100, 100, 100])).toMatchObject({ score: 100, clean: true });
		expect(scoreRounds([100, 0])).toMatchObject({ score: 50, clean: false, passed: false });
	});
});

describe('Find the fault', () => {
	it.each(FAULTS)('has a control that exists on the desk: $id', (f) => {
		const ids = [
			'layer',
			'sends',
			'main-mute',
			'main-fader',
			...f.desk.channels.flatMap((c) => [`mute:${c.id}`, `fader:${c.id}`])
		];
		expect(ids).toContain(f.answer);
		expect(controlName(f.desk, f.answer)).toBeTruthy();
		expect(deskWords(f.desk).length).toBe(f.desk.channels.length + 3);
	});
	it('pays most for finding it first', () => {
		expect(scoreFaults([1, 1, 1])).toMatchObject({ score: 100, clean: true });
		expect(scoreFaults([1, 2]).score).toBe(75);
		expect(scoreFaults([3, 3]).passed).toBe(false);
	});
});

describe('Signal path', () => {
	it.each(PATHS)('never starts in order: $id', (p) => {
		for (let seed = 0; seed < 20; seed++)
			expect(inPlace(p, startOrder(p, seed)).every(Boolean)).toBe(false);
	});
	it('moves stages and scores by checks', () => {
		expect(move(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
		expect(move(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
		expect(scorePaths([1, 1])).toMatchObject({ score: 100, clean: true });
		expect(scorePaths([1, 2]).score).toBe(80);
		expect(scorePaths([3]).passed).toBe(false);
	});
});

describe('Which first?', () => {
	const cards = ['a', 'b', 'c'].map((slug) => ({
		slug,
		title: `Symptom ${slug}`,
		tries: [1, 2, 3, 4].map((n) => ({ text: `${slug} step ${n}` }))
	}));
	it("takes the card's own first step as the answer, among four", () => {
		const qs = questionsFrom(cards, 4);
		expect(qs).toHaveLength(3);
		for (const q of qs) {
			expect(q.options).toHaveLength(4);
			expect(q.options[q.answer]).toBe(`${q.card} step 1`);
		}
	});
	it('leaves out a card without enough to choose from', () => {
		expect(questionsFrom([{ slug: 'x', title: 'X', tries: [{ text: 'only' }] }], 1)).toEqual([]);
	});
	it('scores first picks', () => {
		expect(scoreQuestions([1, 1])).toMatchObject({ score: 100, clean: true });
		expect(scoreQuestions([1, 2]).score).toBe(70);
		expect(scoreQuestions([4]).score).toBe(0);
	});
});

describe('the drill card contract (every card has the same anatomy)', async () => {
	const { DRILLS, drillCard, drillColumns } = await import('./drills.js');
	it('every listed drill has icon, name, job, one line and an action', () => {
		for (const d of DRILLS) {
			const c = drillCard(d);
			expect(c.name && c.job && c.line && c.action && c.href, d.id).toBeTruthy();
			expect(c.href.startsWith('/my/learn/'), d.id).toBe(true);
		}
	});
	it('fails for a drill listed without a field the card needs', () => {
		const bad = { ...DRILLS[0], skill: ' ' };
		expect(() => drillCard(bad)).toThrow(/skill/);
		expect(() => drillCard({ ...DRILLS[0], icon: 'nope' as never })).toThrow(/icon/);
	});
	it('lays the registry out with no card left alone on a row', () => {
		const { mid, wide } = drillColumns(DRILLS.length);
		expect(DRILLS.length % mid).not.toBe(1);
		expect(DRILLS.length % wide).not.toBe(1);
		expect(drillColumns(8)).toEqual({ mid: 2, wide: 4 });
		expect(drillColumns(6)).toEqual({ mid: 2, wide: 3 });
		expect(drillColumns(14)).toEqual({ mid: 2, wide: 4 });
	});
});
