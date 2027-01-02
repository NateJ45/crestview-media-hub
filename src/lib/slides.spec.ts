// The slides trainer: the practice screen's actions, the script builder, the timing judgement,
// the recoveries, the Check yourself drill, and the placeholder words themselves.
import { describe, expect, it } from 'vitest';
import {
	DRILL_QUESTIONS,
	EXPLORE_PARTS,
	FOLLOW_PARTS,
	MOMENT_HINTS,
	SERVICE,
	slidesTrainerChecked
} from '#lib/content/slides-trainer.js';
import {
	act,
	bandLine,
	buildScript,
	catchUp,
	changeSteps,
	itemIndex,
	judgeOffset,
	liveOf,
	matches,
	missedRunning,
	newFollow,
	nextTarget,
	onLive,
	onReach,
	pressFor,
	settle,
	startScreen,
	stepStarts,
	tally,
	wordsOf,
	type Screen
} from '#lib/slides.js';
import { screensRound, scoreScreens, SCREENS_PER_ROUND } from '#lib/practice/screens-on-cue.js';
import { DRILLS, drillsForPath } from '#lib/practice/drills.js';

const opening = FOLLOW_PARTS.find((p) => p.id === 'opening')!;
const idx = (id: string) => itemIndex(id);

describe('the practice screen', () => {
	it('opens on the logo with nothing sent yet, and Next sends the first slide', () => {
		const s = startScreen(opening);
		expect(liveOf(s)).toEqual({ kind: 'logo' });
		const n = act(s, { type: 'next' });
		expect(liveOf(n)).toEqual({ kind: 'slide', item: 'welcome', slide: 'w1' });
	});
	it('moves through an item and on into the next one', () => {
		let s = act(startScreen(opening), { type: 'pick', item: idx('call'), slide: 1 });
		s = act(s, { type: 'next' });
		expect(liveOf(s)).toEqual({ kind: 'slide', item: 'song-door', slide: 'd-v1' });
		expect(s.view).toBe(idx('song-door'));
	});
	it('picking a playlist item shows its slides but sends nothing', () => {
		const s = act(startScreen(opening), { type: 'select', item: idx('reading') });
		expect(s.view).toBe(idx('reading'));
		expect(liveOf(s)).toEqual({ kind: 'logo' });
	});
	it('carries on from the last slide sent after a clear or the logo', () => {
		let s = act(startScreen(opening), { type: 'pick', item: idx('song-door'), slide: 1 });
		s = act(s, { type: 'clear' });
		expect(liveOf(s)).toEqual({ kind: 'clear' });
		s = act(s, { type: 'next' });
		expect(liveOf(s)).toEqual({ kind: 'slide', item: 'song-door', slide: 'd-v2' });
	});
	it('stops at the very end, steps back across items, and stops at the very start', () => {
		const last: Screen = {
			view: SERVICE.length - 1,
			cursor: { item: SERVICE.length - 1, slide: 0 },
			live: 'slide'
		};
		expect(nextTarget(last)).toBeNull();
		expect(act(last, { type: 'next' })).toEqual(last);
		const back = act(last, { type: 'previous' });
		const prev = SERVICE[SERVICE.length - 2];
		expect(back.cursor).toEqual({ item: SERVICE.length - 2, slide: prev.slides.length - 1 });
		const top = act(startScreen(opening), { type: 'next' });
		expect(act(top, { type: 'previous' }).cursor).toEqual({ item: 0, slide: 0 });
		expect(act(startScreen(opening), { type: 'previous' })).toEqual(startScreen(opening));
	});
	it('ignores a pick of a slide that is not there', () => {
		const s = startScreen(opening);
		expect(act(s, { type: 'pick', item: 0, slide: 9 })).toEqual(s);
		expect(act(s, { type: 'select', item: 99 })).toEqual(s);
	});
	it('counts the logo and a clear screen as resting', () => {
		expect(matches({ kind: 'logo' }, { kind: 'rest' })).toBe(true);
		expect(matches({ kind: 'clear' }, { kind: 'rest' })).toBe(true);
		expect(matches({ kind: 'slide', item: 'a', slide: 'b' }, { kind: 'rest' })).toBe(false);
	});
});

describe('the round builder', () => {
	for (const part of FOLLOW_PARTS) {
		it(`builds ${part.id}: starts right, every slide exists, every change reachable`, () => {
			const steps = buildScript(part.id);
			expect(steps.length).toBeGreaterThan(4);
			// The first step matches the starting screen, so nothing is judged before Start.
			expect(matches(liveOf(startScreen(part)), steps[0].expect)).toBe(true);
			for (const st of steps) {
				expect(wordsOf(st.say).length).toBeGreaterThan(0);
				if (st.expect.kind === 'slide') {
					const { item: itemId, slide: slideId } = st.expect;
					const item = SERVICE.find((i) => i.id === itemId);
					expect(item?.slides.some((s) => s.id === slideId)).toBe(true);
				}
			}
			expect(changeSteps(steps).length).toBeGreaterThan(1);
			const starts = stepStarts(steps);
			expect(starts).toHaveLength(steps.length + 1);
			expect(starts.every((v, i) => i === 0 || v > starts[i - 1])).toBe(true);
		});
	}
	it('teaches each recovery somewhere', () => {
		const moments = FOLLOW_PARTS.flatMap((p) => buildScript(p.id).map((s) => s.moment)).filter(
			Boolean
		);
		for (const m of Object.keys(MOMENT_HINTS)) expect(moments).toContain(m);
	});
});

describe('timing', () => {
	it('puts a change in a calm band, measured in words', () => {
		expect(judgeOffset(-1)).toBe('ontime');
		expect(judgeOffset(-2)).toBe('ontime');
		expect(judgeOffset(0.2)).toBe('ontime');
		expect(judgeOffset(-2.1)).toBe('early');
		expect(judgeOffset(0.5)).toBe('late');
	});
	it('says it calmly, with sung or said to match the item', () => {
		expect(bandLine('early', 'sung')).toMatch(/sung/);
		expect(bandLine('early', 'read')).toMatch(/said/);
		for (const b of ['early', 'ontime', 'late'] as const)
			expect(bandLine(b, 'sung')).not.toMatch(/fail|wrong|bad/i);
	});
});

/** Plays a part: `presses` maps a step to a word position inside it and the action to take. */
function play(
	partId: 'opening' | 'middle' | 'end',
	presses: [number, number, Parameters<typeof act>[1]][]
) {
	const part = FOLLOW_PARTS.find((p) => p.id === partId)!;
	const steps = buildScript(partId);
	const starts = stepStarts(steps);
	let screen = startScreen(part);
	let f = newFollow();
	for (let step = 0; step < steps.length; step++) {
		f = onReach(f, steps, liveOf(screen), step);
		for (const [at, word, a] of presses.filter((p) => p[0] === step)) {
			screen = act(screen, a);
			f = onLive(f, steps, liveOf(screen), step, starts[step] + word);
		}
	}
	return { f: onReach(f, steps, liveOf(screen), steps.length), steps, screen };
}

describe('following a service', () => {
	it('judges a change on the last word as on time', () => {
		const steps = buildScript('opening');
		const lastWord = wordsOf(steps[0].say).length - 1;
		const { f } = play('opening', [[0, lastWord, { type: 'next' }]]);
		const first = changeSteps(steps)[0];
		expect(f.results[first]).toMatchObject({ band: 'ontime', missed: false });
	});
	it('judges a change two lines early as early, and one after the line starts as late', () => {
		const steps = buildScript('opening');
		const c = changeSteps(steps)[1]; // welcome -> call to worship
		const early = play('opening', [
			[0, 4, { type: 'next' }],
			[c - 2, 0, { type: 'next' }]
		]);
		expect(early.f.results[c].band).toBe('early');
		const late = play('opening', [
			[0, 4, { type: 'next' }],
			[c, 3, { type: 'next' }]
		]);
		expect(late.f.results[c]).toMatchObject({ band: 'late', missed: false });
	});
	it('marks a change the leader passed as missed, calmly', () => {
		const { f, steps } = play('opening', []);
		const c = changeSteps(steps)[0];
		expect(f.results[c]).toMatchObject({ band: 'late', missed: true });
		expect(bandLine('late', 'read', true)).toMatch(/last word/);
	});
	it('one too far: Previous straight away puts it right', () => {
		const steps = buildScript('opening');
		const c = changeSteps(steps)[0];
		const { f } = play('opening', [
			[c - 1, 4, { type: 'next' }],
			[c - 1, 4, { type: 'next' }],
			[c - 1, 4, { type: 'previous' }]
		]);
		expect(f.results[c].band).toBe('ontime');
	});
	it('the leader skips an item: picking the reading from the playlist gets there', () => {
		const steps = buildScript('middle');
		const toReading = steps.findIndex((s) => s.expect.kind === 'slide');
		const pressAt = toReading - 1;
		const words = wordsOf(steps[pressAt].say).length - 1;
		const { f } = play('middle', [
			[pressAt, words, { type: 'select', item: idx('reading') }],
			[pressAt, words, { type: 'pick', item: idx('reading'), slide: 0 }]
		]);
		expect(f.results[toReading].band).toBe('ontime');
		// Next alone would have sent the notices.
		const next = play('middle', [[pressAt, words, { type: 'next' }]]);
		expect(next.f.results[toReading]).toMatchObject({ missed: true });
	});
	it('the band repeats a chorus: clicking the Chorus slide jumps back to it', () => {
		const steps = buildScript('end');
		const again = steps.findIndex((s) => s.moment === 'repeat');
		const at = wordsOf(steps[again - 1].say).length - 1;
		const river = idx('song-river');
		const { f } = play('end', [[again - 1, at, { type: 'pick', item: river, slide: 1 }]]);
		expect(f.results[again].band).toBe('ontime');
	});
	it('clear or logo at the end of an item both count', () => {
		const steps = buildScript('end');
		const end = steps.length - 1;
		expect(steps[end].moment).toBe('end');
		const at = wordsOf(steps[end - 1].say).length - 1;
		for (const a of [{ type: 'logo' }, { type: 'clear' }] as const) {
			const { f } = play('end', [[end - 1, at, a]]);
			expect(f.results[end].band).toBe('ontime');
		}
	});
	it('a change made early and then undone is not counted', () => {
		const steps = buildScript('opening');
		const c = changeSteps(steps)[0];
		let f = newFollow();
		const starts = stepStarts(steps);
		const screen = act(startScreen(opening), { type: 'next' });
		f = onLive(f, steps, liveOf(screen), 0, starts[0]);
		expect(f.early?.step).toBe(c);
		f = onLive(f, steps, liveOf(act(screen, { type: 'logo' })), 0, starts[0] + 1);
		expect(f.early).toBeNull();
	});
	it('tallies counts only, with no score', () => {
		const { f } = play('opening', []);
		const t = tally(f);
		expect(Object.keys(t)).toEqual(['early', 'ontime', 'late']);
		expect(t.late).toBe(changeSteps(buildScript('opening')).length);
	});
});

describe('Check yourself: Screens on cue', () => {
	it('is a ProPresenter drill on the pro path', () => {
		expect(drillsForPath('pro').map((d) => d.id)).toContain('screens-on-cue');
		expect(DRILLS.find((d) => d.id === 'screens-on-cue')?.words.length).toBeGreaterThan(40);
	});
	it('every question is answerable, with four different choices that each say what happens', () => {
		for (const q of DRILL_QUESTIONS) {
			expect(q.choices).toHaveLength(4);
			expect(new Set(q.choices.map((c) => c.action)).size).toBe(4);
			expect(q.choices.filter((c) => c.action === q.answer)).toHaveLength(1);
			for (const c of q.choices) expect(c.then.length).toBeGreaterThan(10);
		}
	});
	it('asks the three moments the brief names', () => {
		const ids = DRILL_QUESTIONS.map((q) => q.id);
		for (const id of ['skip', 'repeat', 'ended']) expect(ids).toContain(id);
	});
	it('builds a repeatable round of five with the right answer marked after shuffling', () => {
		const a = screensRound(7);
		expect(a).toHaveLength(SCREENS_PER_ROUND);
		expect(screensRound(7)).toEqual(a);
		for (const q of a) expect(q.choices[q.right].action).toBe(q.answer);
	});
	it('scores first picks fully and never below zero', () => {
		expect(scoreScreens([1, 1, 1, 1, 1])).toMatchObject({ score: 100, clean: true });
		expect(scoreScreens([4, 4]).score).toBe(0);
	});
});

describe('the placeholder words', () => {
	const all = [
		...SERVICE.flatMap((i) => [i.title, ...i.slides.flatMap((s) => [s.group, ...s.lines])]),
		...FOLLOW_PARTS.flatMap((p) => [p.title, p.what, ...buildScript(p.id).map((s) => s.say)]),
		...EXPLORE_PARTS.flatMap((p) => [p.name, p.what, p.sunday, p.careful ?? '', p.keys ?? '']),
		...Object.values(MOMENT_HINTS),
		...DRILL_QUESTIONS.flatMap((q) => [
			q.situation,
			q.live,
			q.why,
			...q.choices.flatMap((c) => [c.label, c.then])
		])
	].join('\n');

	it('are never a well-known hymn, song or passage', () => {
		const known = [
			/amazing grace/i,
			/how great thou art/i,
			/holy,? holy,? holy/i,
			/great is thy faithfulness/i,
			/bless the lord/i,
			/in christ alone/i,
			/the lord is my shepherd/i,
			/our father,? who art/i,
			/it is well with my soul/i,
			/be thou my vision/i,
			/how great is our god/i,
			/what a beautiful name/i
		];
		for (const k of known) expect(all).not.toMatch(k);
	});
	it('name no people and no booth details', () => {
		expect(all).not.toMatch(/@|https?:|\b\d{3}[-. ]\d{3,4}\b/);
		expect(all).not.toMatch(/Crestview|Josh|Jess|Nathan/);
		expect(all).not.toMatch(/password|login|ip address/i);
	});
	it('keep explanations short: no sentence over 25 words', () => {
		const sentences = all.split(/(?<=[.!?:])\s+|\n/).filter(Boolean);
		for (const s of sentences) expect(wordsOf(s).length, s).toBeLessThanOrEqual(25);
	});
	it('say they are being checked until the booth set-up is confirmed', () => {
		expect(slidesTrainerChecked).toBe(false);
		expect(all).not.toMatch(/—/);
	});
});

describe('two misses in a row, and it shows the moment', () => {
	const steps = buildScript('opening');
	const [first, second, third] = changeSteps(steps);

	it('counts the misses at the end of the round so far, not all of them', () => {
		expect(missedRunning(newFollow())).toBe(0);
		const missed = settle(newFollow(), steps, second);
		expect(missedRunning(missed)).toBe(2);
		const hit = {
			...missed,
			results: { ...missed.results, [third]: { band: 'ontime' as const, offset: 0, missed: false } }
		};
		expect(missedRunning(hit)).toBe(0);
	});

	it('settles what the leader has passed, and nothing after it', () => {
		const f = settle(newFollow(), steps, first);
		expect(f.results[first]).toMatchObject({ band: 'late', missed: true });
		expect(f.results[second]).toBeUndefined();
		// A change already judged keeps its judgement.
		const kept = settle(play('opening', [[0, 4, { type: 'next' }]]).f, steps, first);
		expect(kept.results[first].missed).toBe(false);
	});

	it('puts the screen right after a miss, so Next is the right press again', () => {
		const behind = startScreen(FOLLOW_PARTS.find((p) => p.id === 'opening')!);
		const right = catchUp(behind, steps[second].expect);
		expect(matches(liveOf(right), steps[second].expect)).toBe(true);
		expect(matches(liveOf(act(right, { type: 'next' })), steps[third].expect)).toBe(
			pressFor(right, steps[third].expect).type === 'next'
		);
		// Already right: the same screen, untouched.
		expect(catchUp(right, steps[second].expect)).toBe(right);
	});

	it.each(FOLLOW_PARTS.map((p) => p.id))(
		'names one press that is right, all through "%s"',
		(id) => {
			const script = buildScript(id);
			let screen = startScreen(FOLLOW_PARTS.find((p) => p.id === id)!);
			for (const c of changeSteps(script)) {
				const press = pressFor(screen, script[c].expect);
				screen = act(screen, press);
				expect(matches(liveOf(screen), script[c].expect), `${id}, line ${c}`).toBe(true);
			}
		}
	);
});
