// The shared shape for the "pick one" drills (Shoot or skip, Recap clip, On air?, Fix or flag):
// a moment, a few choices that each say why, and sometimes one "put these in order". Drawn
// pictures are plain data (`Shot`) that `ShotArt.svelte` draws; nothing here is a photograph,
// a real person or this church's own kit. Scoring is the "Which first?" rule. Pure.
import { shuffled } from './drills.js';
export { scoreQuestions as scorePicks } from './which-first.js';

/** A drawn frame: what is in it and how it was taken. Generic figures only. */
export interface Shot {
	size: 'wide' | 'mid' | 'close' | 'detail';
	subject: 'speaker' | 'band' | 'room' | 'hands' | 'singers' | 'title' | 'empty' | 'child';
	/** Degrees the horizon leans. */
	tilt?: number;
	/** Soft or shaken. */
	blur?: boolean;
	/** Underexposed. */
	dark?: boolean;
	/** The words a screen reader hears instead of the picture. */
	alt: string;
}

/** The tally lamp on a camera: Live (on air), Next (in preview) or Off. */
export type Tally = 'live' | 'next' | 'off';

export interface PickOption {
	text: string;
	/** A drawn picture for this choice. */
	shot?: Shot;
}

export interface PickData {
	id: string;
	prompt: string;
	options: readonly PickOption[];
	/** Index of the right option in `options` as written. */
	answer: number;
	/** Why the right one is right: shown once it is found. */
	why: string;
	/** A drawn picture for the whole moment. */
	shot?: Shot;
	/** The camera's tally lamp for this moment (On air?). */
	tally?: Tally;
}

export interface OrderData {
	id: string;
	prompt: string;
	/** The right order. */
	steps: readonly string[];
	why: string;
}

export type PickQuestion =
	| ({ kind: 'choice' } & Omit<PickData, 'options'> & { options: PickOption[] })
	| { kind: 'order'; id: string; prompt: string; steps: string[]; start: string[]; why: string };

/** Shuffles until the order is not already right (lists of two or more). */
export function orderStart(steps: readonly string[], seed: number): string[] {
	for (let i = 0; i < 8; i++) {
		const s = shuffled(steps, seed + i * 11);
		if (s.some((x, j) => x !== steps[j])) return s;
	}
	return [...steps].reverse();
}

export const orderIsRight = (steps: readonly string[], order: readonly string[]): boolean =>
	steps.length === order.length && steps.every((s, i) => order[i] === s);

/** A choice question with its options in a repeatable order (or as written when `fixed`). */
export function asChoice(q: PickData, seed: number, fixed = false): PickQuestion {
	const right = q.options[q.answer];
	const options = fixed ? [...q.options] : shuffled(q.options, seed);
	return { ...q, kind: 'choice', options, answer: options.indexOf(right) };
}

export function asOrder(q: OrderData, seed: number): PickQuestion {
	return {
		kind: 'order',
		id: q.id,
		prompt: q.prompt,
		why: q.why,
		steps: [...q.steps],
		start: orderStart(q.steps, seed)
	};
}

/** `n` choice questions from a bank, each with its options shuffled for this round. */
export function choiceRound(
	bank: readonly PickData[],
	seed: number,
	n: number,
	fixed = false
): PickQuestion[] {
	return shuffled(bank, seed)
		.slice(0, n)
		.map((q, i) => asChoice(q, seed + i * 13 + 5, fixed));
}

/** Problems with a bank, for its spec: every answer exists, every option says something. */
export function bankProblems(bank: readonly PickData[]): string[] {
	const out: string[] = [];
	const ids = new Set<string>();
	for (const q of bank) {
		if (ids.has(q.id)) out.push(`${q.id}: id used twice`);
		ids.add(q.id);
		if (q.options.length < 2) out.push(`${q.id}: fewer than two options`);
		if (!q.options[q.answer]) out.push(`${q.id}: answer is not an option`);
		if (new Set(q.options.map((o) => o.text)).size !== q.options.length)
			out.push(`${q.id}: two options say the same`);
		if (q.why.trim().length < 20) out.push(`${q.id}: why is too short`);
		if (/—/.test(JSON.stringify(q))) out.push(`${q.id}: has an em-dash`);
	}
	return out;
}
