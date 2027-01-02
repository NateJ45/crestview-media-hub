// The slides trainer's logic (docs/REFERENCE.md "Slides trainer"): the practice screen's state and
// actions, the follow-along script and its timing judgement. Pure, no bindings, no clock: the
// components run the clock and pass positions in words, so the same rules work at any speed and
// in step-by-step mode.
import {
	FOLLOW_PARTS,
	SERVICE,
	type Expect,
	type FollowPart,
	type PracticeItem,
	type ScriptStep
} from '#lib/content/slides-trainer.js';

// ---------------------------------------------------------------------------------------------
// The screen

export interface Cursor {
	item: number;
	slide: number;
}

export interface Screen {
	/** The playlist item whose slides the grid shows. */
	view: number;
	/** The slide last sent to the screens, or null before any in this round. */
	cursor: Cursor | null;
	/** What is live: the cursor's slide, the logo or a clear screen. */
	live: 'slide' | 'logo' | 'clear';
}

export type Live =
	{ kind: 'slide'; item: string; slide: string } | { kind: 'logo' } | { kind: 'clear' };

export const itemIndex = (id: string, service: readonly PracticeItem[] = SERVICE): number =>
	service.findIndex((i) => i.id === id);

export function startScreen(part: FollowPart, service: readonly PracticeItem[] = SERVICE): Screen {
	const item = itemIndex(part.start.item, service);
	const slide = service[item].slides.findIndex((s) => s.id === part.start.slide);
	return part.start.live === 'slide'
		? { view: item, cursor: { item, slide }, live: 'slide' }
		: { view: item, cursor: null, live: 'logo' };
}

/** The slide Next would send, or null at the very end. */
export function nextTarget(s: Screen, service: readonly PracticeItem[] = SERVICE): Cursor | null {
	if (!s.cursor) return { item: s.view, slide: 0 };
	// After a clear or the logo, Next carries on from the last slide sent.
	const { item, slide } = s.cursor;
	if (slide + 1 < service[item].slides.length) return { item, slide: slide + 1 };
	if (item + 1 < service.length) return { item: item + 1, slide: 0 };
	return null;
}

/** The slide Previous would send (back into the item before at a first slide), or null. */
export function previousTarget(
	s: Screen,
	service: readonly PracticeItem[] = SERVICE
): Cursor | null {
	if (!s.cursor) return null;
	const { item, slide } = s.cursor;
	if (slide > 0) return { item, slide: slide - 1 };
	if (item > 0) return { item: item - 1, slide: service[item - 1].slides.length - 1 };
	return { item, slide };
}

const send = (c: Cursor): Screen => ({ view: c.item, cursor: c, live: 'slide' });

export type ScreenAction =
	| { type: 'next' }
	| { type: 'previous' }
	| { type: 'pick'; item: number; slide: number }
	| { type: 'select'; item: number }
	| { type: 'clear' }
	| { type: 'logo' };

export function act(
	s: Screen,
	a: ScreenAction,
	service: readonly PracticeItem[] = SERVICE
): Screen {
	switch (a.type) {
		case 'next': {
			const t = nextTarget(s, service);
			return t ? send(t) : s;
		}
		case 'previous': {
			const t = previousTarget(s, service);
			return t ? send(t) : s;
		}
		case 'pick':
			return service[a.item]?.slides[a.slide] ? send({ item: a.item, slide: a.slide }) : s;
		case 'select':
			return service[a.item] ? { ...s, view: a.item } : s;
		case 'clear':
			return { ...s, live: 'clear' };
		case 'logo':
			return { ...s, live: 'logo' };
	}
}

export function liveOf(s: Screen, service: readonly PracticeItem[] = SERVICE): Live {
	if (s.live !== 'slide' || !s.cursor) return { kind: s.live === 'slide' ? 'clear' : s.live };
	const item = service[s.cursor.item];
	return { kind: 'slide', item: item.id, slide: item.slides[s.cursor.slide].id };
}

/** A resting screen is the logo or a clear screen: which one the booth uses is being checked. */
export function matches(live: Live, want: Expect): boolean {
	if (want.kind === 'rest') return live.kind === 'logo' || live.kind === 'clear';
	return live.kind === 'slide' && live.item === want.item && live.slide === want.slide;
}

export const sameExpect = (a: Expect, b: Expect): boolean =>
	a.kind === 'rest'
		? b.kind === 'rest'
		: b.kind === 'slide' && a.item === b.item && a.slide === b.slide;

// ---------------------------------------------------------------------------------------------
// The script

const rest = (say: string, moment?: ScriptStep['moment']): ScriptStep => ({
	say,
	expect: { kind: 'rest' },
	pace: 'read',
	...(moment ? { moment } : {})
});

function slideSteps(
	item: PracticeItem,
	slideId: string,
	moment?: ScriptStep['moment'],
	spoken?: readonly string[]
): ScriptStep[] {
	const slide = item.slides.find((s) => s.id === slideId)!;
	return (spoken ?? slide.lines).map((say, i) => ({
		say,
		expect: { kind: 'slide', item: item.id, slide: slideId },
		pace: item.pace,
		...(i === 0 && moment ? { moment } : {})
	}));
}

const byId = (id: string) => SERVICE[itemIndex(id)];

/** The steps for one part of the service, recoveries included. */
export function buildScript(partId: FollowPart['id']): ScriptStep[] {
	const door = byId('song-door');
	const river = byId('song-river');
	switch (partId) {
		case 'opening':
			return [
				rest('(The leader walks to the front.)'),
				...slideSteps(byId('welcome'), 'w1', undefined, [
					'Good morning, everyone, and welcome.',
					'It is good to have you with us today.'
				]),
				...slideSteps(byId('call'), 'c1'),
				...slideSteps(byId('call'), 'c2'),
				...['d-v1', 'd-c', 'd-v2', 'd-c2'].flatMap((id) => slideSteps(door, id))
			];
		case 'middle':
			return [
				rest('(The first song has just finished.)'),
				rest('The notices are in your bulletin this week,', 'skip'),
				rest('so let us go straight to our reading.'),
				...slideSteps(byId('reading'), 'r1'),
				...slideSteps(byId('reading'), 'r2'),
				rest('(The reader sits down.)', 'rest'),
				...slideSteps(byId('sermon'), 's1', undefined, [
					'Our sermon today is called Light for the Next Step.'
				]),
				rest('(The sermon begins. In practice, just a few lines.)', 'rest'),
				rest('(The preacher keeps talking.)')
			];
		case 'end':
			return [
				rest('(The band plays the introduction.)'),
				...slideSteps(river, 'm-v1'),
				...slideSteps(river, 'm-c'),
				...slideSteps(river, 'm-v2'),
				...slideSteps(river, 'm-c', 'repeat'),
				...slideSteps(byId('closing'), 'x1', undefined, [
					'Go gently into the week ahead.',
					'Go in peace.'
				]),
				rest('(People start to leave.)', 'end')
			];
	}
}

export const partById = (id: string): FollowPart | undefined =>
	FOLLOW_PARTS.find((p) => p.id === id);

export const wordsOf = (line: string): string[] => line.split(/\s+/).filter(Boolean);

/** Where each step starts, in words from the start of the script, plus the total at the end. */
export function stepStarts(steps: readonly ScriptStep[]): number[] {
	const out = [0];
	for (const s of steps) out.push(out[out.length - 1] + wordsOf(s.say).length);
	return out;
}

/** The steps where the screen should change (the first step is where the round starts). */
export const changeSteps = (steps: readonly ScriptStep[]): number[] =>
	steps.flatMap((s, i) => (i > 0 && !sameExpect(s.expect, steps[i - 1].expect) ? [i] : []));

/** Milliseconds each word is held, at normal speed. */
export const WORD_MS = { sung: 640, read: 430 } as const;
/** "Slower" stretches every word by this much. */
export const SLOWER = 1.6;

// ---------------------------------------------------------------------------------------------
// Timing

export type Band = 'early' | 'ontime' | 'late';

/** On time: from two words before the new line until half a word into it. */
export const ON_TIME = { before: 2, after: 0.5 } as const;

/** `offset` is in words: where the leader was when the screen came right, minus the change point. */
export function judgeOffset(offset: number): Band {
	if (offset < -ON_TIME.before) return 'early';
	if (offset >= ON_TIME.after) return 'late';
	return 'ontime';
}

export const BAND_WORDS: Record<Band, string> = {
	early: 'A little early',
	ontime: 'On time',
	late: 'A little late'
};

export function bandLine(band: Band, pace: 'sung' | 'read', missed = false): string {
	const done = pace === 'sung' ? 'sung' : 'said';
	if (missed)
		return `The leader moved on, so the right words are up for you now. Be ready for the last word of this slide.`;
	if (band === 'early') return `The words left the screen before they were ${done}.`;
	if (band === 'late') return `The room reached the new words before they were up.`;
	return `The next words were up just before they were ${done}.`;
}

export interface Judged {
	band: Band;
	offset: number;
	missed: boolean;
}

export interface Follow {
	/** Judged changes, by step index. */
	results: Record<number, Judged>;
	/** A change made before its step started, waiting for the leader to get there. */
	early: { step: number; offset: number } | null;
}

export const newFollow = (): Follow => ({ results: {}, early: null });

/** The first change still waiting for a judgement. */
function pendingStep(f: Follow, changes: readonly number[]): number | null {
	return changes.find((c) => !(c in f.results)) ?? null;
}

/**
 * The screen changed while the leader was at `pos` (words from the start, inside step `step`).
 * A change that makes the screen right for the next change is judged against that change.
 */
export function onLive(
	f: Follow,
	steps: readonly ScriptStep[],
	live: Live,
	step: number,
	pos: number
): Follow {
	const changes = changeSteps(steps);
	const starts = stepStarts(steps);
	const j = pendingStep(f, changes);
	if (j === null || !matches(live, steps[j].expect)) {
		// Moving away from a change made early cancels it.
		return f.early ? { ...f, early: null } : f;
	}
	const offset = pos - starts[j];
	if (j > step) return { ...f, early: { step: j, offset } };
	return {
		results: { ...f.results, [j]: { band: judgeOffset(offset), offset, missed: false } },
		early: null
	};
}

/**
 * The leader has reached step `step` (live is what is on the screens now). An early change still
 * standing is judged; a change the leader has passed without the screen changing is "missed".
 */
export function onReach(f: Follow, steps: readonly ScriptStep[], live: Live, step: number): Follow {
	const changes = changeSteps(steps);
	const starts = stepStarts(steps);
	const results = { ...f.results };
	let early = f.early;
	for (const c of changes) {
		if (c > step || c in results) continue;
		if (early && early.step === c && matches(live, steps[c].expect)) {
			results[c] = { band: judgeOffset(early.offset), offset: early.offset, missed: false };
			early = null;
		} else if (c < step) {
			results[c] = { band: 'late', offset: starts[c + 1] - starts[c], missed: true };
		}
	}
	if (early && early.step <= step) early = null;
	return { results, early };
}

/**
 * Everything up to and including step `step` is settled: a change still waiting is missed. The
 * practice calls it just before it shows the moment, so the press it waits for is the next one.
 */
export function settle(f: Follow, steps: readonly ScriptStep[], step: number): Follow {
	const starts = stepStarts(steps);
	const results = { ...f.results };
	for (const c of changeSteps(steps))
		if (c <= step && !(c in results))
			results[c] = { band: 'late', offset: starts[c + 1] - starts[c], missed: true };
	return { results, early: null };
}

/** The screen put right for a step, as somebody beside you would: Next then leads to the next words. */
export function catchUp(s: Screen, want: Expect): Screen {
	if (matches(liveOf(s), want)) return s;
	if (want.kind === 'rest') return act(s, { type: 'clear' });
	const item = itemIndex(want.item);
	return send({ item, slide: SERVICE[item].slides.findIndex((x) => x.id === want.slide) });
}

/** The one press that puts the screen right from here: Next when Next gets there. */
export function pressFor(s: Screen, want: Expect): ScreenAction {
	if (want.kind === 'rest') return { type: 'clear' };
	if (matches(liveOf(act(s, { type: 'next' })), want)) return { type: 'next' };
	const { cursor } = catchUp(s, want);
	return { type: 'pick', item: cursor!.item, slide: cursor!.slide };
}

/** Misses in a row before the practice stops and shows when to press, once a round. */
export const SHOW_AFTER = 2;

/** How many of the latest judged changes were missed, one after another. */
export function missedRunning(f: Follow): number {
	const done = Object.keys(f.results)
		.map(Number)
		.sort((a, b) => b - a);
	const hit = done.findIndex((k) => !f.results[k].missed);
	return hit < 0 ? done.length : hit;
}

/** The whole round as counts, with no score: Try it saves nothing. */
export function tally(f: Follow): Record<Band, number> {
	const out: Record<Band, number> = { early: 0, ontime: 0, late: 0 };
	for (const r of Object.values(f.results)) out[r.band]++;
	return out;
}
